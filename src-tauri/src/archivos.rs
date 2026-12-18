use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use tauri::AppHandle;
use tauri::Manager;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

/// 50 MiB. El contrato lo llama 50 MB.
const TAMANO_MAXIMO: usize = 50 * 1024 * 1024;
const NOMBRE_MAXIMO: usize = 150;

/// Rutas que `guardar_archivo` escribió en esta sesión.
/// `abrir_archivo_guardado` rechaza cualquier otra.
#[derive(Default)]
pub struct ArchivosGuardados {
    rutas: Mutex<HashSet<PathBuf>>,
}

impl ArchivosGuardados {
    fn bloquear(&self) -> std::sync::MutexGuard<'_, HashSet<PathBuf>> {
        self.rutas
            .lock()
            .unwrap_or_else(|envenenado| envenenado.into_inner())
    }

    fn registrar(&self, ruta: &Path) {
        if let Ok(canonica) = std::fs::canonicalize(ruta) {
            self.bloquear().insert(canonica);
        }
    }

    /// Devuelve la ruta canónica guardada en esta sesión, no el texto recibido.
    fn permite(&self, ruta: &Path) -> Option<PathBuf> {
        let canonica = std::fs::canonicalize(ruta).ok()?;
        self.bloquear().get(&canonica).cloned()
    }
}

#[tauri::command]
pub async fn guardar_archivo(
    aplicacion: AppHandle,
    estado: tauri::State<'_, ArchivosGuardados>,
    nombre: String,
    contenido: Vec<u8>,
) -> Result<Option<String>, String> {
    let nombre = nombre_de_archivo(&nombre)?;
    validar_contenido(&contenido)?;

    let aplicacion_dialogo = aplicacion.clone();
    let elegida =
        tauri::async_runtime::spawn_blocking(move || elegir_ruta(&aplicacion_dialogo, &nombre))
            .await
            .map_err(|_| "No se pudo abrir el diálogo para guardar.".to_string())?;

    let Some(ruta) = elegida? else {
        return Ok(None);
    };

    let ruta_escritura = ruta.clone();
    tauri::async_runtime::spawn_blocking(move || std::fs::write(ruta_escritura, contenido))
        .await
        .map_err(|_| "No se pudo guardar el archivo.".to_string())?
        .map_err(error_al_guardar)?;
    estado.registrar(&ruta);
    ruta_a_texto(&ruta).map(Some)
}

#[tauri::command]
pub fn abrir_archivo_guardado(
    aplicacion: AppHandle,
    estado: tauri::State<'_, ArchivosGuardados>,
    ruta: String,
) -> Result<(), String> {
    let pedida = PathBuf::from(&ruta);
    let Some(guardada) = estado.permite(&pedida) else {
        return Err("Solo puedes abrir un archivo que guardaste en esta sesión.".to_string());
    };
    if !es_xlsx_regular(&guardada) {
        return Err("No se pudo abrir el archivo.".to_string());
    }

    // `canonicalize` en Windows antepone `\\?\`. El shell no abre esa forma;
    // la ruta sigue siendo la guardada, no el texto que mandó la interfaz.
    let ruta_abrir = ruta_sin_prefijo_verbatim(&guardada);
    aplicacion
        .opener()
        .open_path(ruta_a_texto(&ruta_abrir)?, None::<&str>)
        .map_err(|_| "No se pudo abrir el archivo.".to_string())
}

fn elegir_ruta(aplicacion: &AppHandle, nombre: &str) -> Result<Option<PathBuf>, String> {
    let mut dialogo = aplicacion
        .dialog()
        .file()
        .add_filter("Libro de Excel (*.xlsx)", &["xlsx"])
        .set_file_name(nombre)
        .set_title("Guardar como");

    if let Some(ventana) = aplicacion.get_webview_window("main") {
        dialogo = dialogo.set_parent(&ventana);
    }

    let Some(elegido) = dialogo.blocking_save_file() else {
        return Ok(None);
    };

    let ruta = elegido
        .into_path()
        .map_err(|_| "No se pudo usar la ruta que elegiste.".to_string())?;
    Ok(Some(forzar_xlsx_en_ruta(ruta)?))
}

fn nombre_de_archivo(nombre: &str) -> Result<String, String> {
    let nombre = nombre.trim();
    if nombre.is_empty() {
        return Err("Escribe un nombre para el archivo.".to_string());
    }
    // El tope es del nombre que escribes, antes de agregar .xlsx.
    if nombre.chars().count() > NOMBRE_MAXIMO {
        return Err("El nombre es demasiado largo. Usa 150 caracteres como máximo.".to_string());
    }
    if nombre_prohibido(nombre) {
        return Err(
            "El nombre no puede incluir carpetas, «..» ni caracteres o nombres que Windows no permite."
                .to_string(),
        );
    }

    let archivo = forzar_xlsx(nombre);
    if archivo.is_empty() || nombre_prohibido(&archivo) {
        return Err("Escribe un nombre para el archivo.".to_string());
    }
    Ok(archivo)
}

fn nombre_prohibido(nombre: &str) -> bool {
    const INVALIDOS: &[char] = &['<', '>', ':', '"', '|', '?', '*'];
    nombre.contains('/')
        || nombre.contains('\\')
        || nombre.contains("..")
        || nombre.chars().any(|caracter| caracter.is_control())
        || nombre.contains(INVALIDOS)
        || nombre_reservado_de_windows(nombre)
}

/// Windows reserva la parte anterior al primer punto (`CON.xlsx`, `COM1.txt`),
/// en mayúsculas y sin espacios ni puntos finales.
fn nombre_reservado_de_windows(nombre: &str) -> bool {
    let base = match nombre.split_once('.') {
        Some((base, _)) => base,
        None => nombre,
    };
    let base = base.trim_end_matches([' ', '.']);
    matches!(
        base.to_ascii_uppercase().as_str(),
        "CON"
            | "PRN"
            | "AUX"
            | "NUL"
            | "COM1"
            | "COM2"
            | "COM3"
            | "COM4"
            | "COM5"
            | "COM6"
            | "COM7"
            | "COM8"
            | "COM9"
            | "LPT1"
            | "LPT2"
            | "LPT3"
            | "LPT4"
            | "LPT5"
            | "LPT6"
            | "LPT7"
            | "LPT8"
            | "LPT9"
    )
}

fn forzar_xlsx(nombre: &str) -> String {
    let base = match nombre.rfind('.') {
        Some(indice) if indice > 0 => &nombre[..indice],
        _ => nombre,
    };
    let base = base.trim_end_matches('.');
    if base.is_empty() {
        return String::new();
    }
    format!("{base}.xlsx")
}

fn forzar_xlsx_en_ruta(mut ruta: PathBuf) -> Result<PathBuf, String> {
    let ya_es_xlsx = ruta
        .extension()
        .is_some_and(|extension| extension.eq_ignore_ascii_case("xlsx"));
    if ya_es_xlsx {
        return Ok(ruta);
    }
    ruta.set_extension("xlsx");
    if ruta.exists() {
        return Err(
            "Ya existe un archivo con ese nombre. Elige otro nombre o escríbelo terminado en .xlsx."
                .to_string(),
        );
    }
    Ok(ruta)
}

fn es_xlsx_regular(ruta: &Path) -> bool {
    let Ok(metadatos) = std::fs::symlink_metadata(ruta) else {
        return false;
    };
    metadatos.is_file()
        && ruta
            .extension()
            .is_some_and(|extension| extension.eq_ignore_ascii_case("xlsx"))
}

fn ruta_sin_prefijo_verbatim(ruta: &Path) -> PathBuf {
    let Some(texto) = ruta.to_str() else {
        return ruta.to_path_buf();
    };
    if let Some(unc) = texto.strip_prefix(r"\\?\UNC\") {
        return PathBuf::from(format!(r"\\{unc}"));
    }
    if let Some(normal) = texto.strip_prefix(r"\\?\") {
        return PathBuf::from(normal);
    }
    ruta.to_path_buf()
}

fn validar_tamano(tamano: usize) -> Result<(), String> {
    if tamano == 0 {
        return Err("El archivo está vacío. No hay nada que guardar.".to_string());
    }
    if tamano > TAMANO_MAXIMO {
        return Err("El archivo pesa más de 50 MB.".to_string());
    }
    Ok(())
}

fn validar_contenido(contenido: &[u8]) -> Result<(), String> {
    validar_tamano(contenido.len())?;
    if !contenido.starts_with(b"PK\x03\x04") {
        return Err("El archivo no es un libro de Excel válido.".to_string());
    }
    Ok(())
}

fn ruta_a_texto(ruta: &Path) -> Result<String, String> {
    ruta.to_str()
        .map(ToOwned::to_owned)
        .ok_or_else(|| "No se pudo usar la ruta que elegiste.".to_string())
}

fn error_al_guardar(error: std::io::Error) -> String {
    match error.kind() {
        std::io::ErrorKind::PermissionDenied => {
            "No tienes permiso para guardar en esa carpeta.".to_string()
        }
        std::io::ErrorKind::NotFound => {
            "No se encontró la carpeta donde quieres guardar.".to_string()
        }
        _ => "No se pudo guardar el archivo.".to_string(),
    }
}

#[cfg(test)]
mod pruebas {
    use super::{
        ArchivosGuardados, TAMANO_MAXIMO, es_xlsx_regular, forzar_xlsx_en_ruta, nombre_de_archivo,
        validar_contenido, validar_tamano,
    };
    use std::path::PathBuf;
    use std::sync::atomic::{AtomicU64, Ordering};

    fn directorio_temporal(nombre: &str) -> PathBuf {
        static N: AtomicU64 = AtomicU64::new(0);
        let n = N.fetch_add(1, Ordering::Relaxed);
        let directorio =
            std::env::temp_dir().join(format!("inventario-{nombre}-{n}-{}", std::process::id()));
        std::fs::create_dir_all(&directorio).expect("directorio temporal");
        directorio
    }

    #[test]
    fn nombre_valido() {
        let nombre = nombre_de_archivo("Inventario marzo.xlsx").expect("nombre válido");
        assert_eq!(nombre, "Inventario marzo.xlsx");
    }

    #[test]
    fn nombre_con_barra() {
        assert!(nombre_de_archivo("carpeta/inventario.xlsx").is_err());
    }

    #[test]
    fn nombre_con_barra_invertida() {
        assert!(nombre_de_archivo("carpeta\\inventario.xlsx").is_err());
    }

    #[test]
    fn nombre_con_puntos_dobles() {
        assert!(nombre_de_archivo("..").is_err());
        assert!(nombre_de_archivo("informe..final.xlsx").is_err());
    }

    #[test]
    fn nombre_vacio() {
        assert!(nombre_de_archivo("").is_err());
        assert!(nombre_de_archivo("   ").is_err());
    }

    #[test]
    fn nombre_sin_extension_agrega_xlsx() {
        assert_eq!(
            nombre_de_archivo("inventario").expect("sin extensión"),
            "inventario.xlsx"
        );
    }

    #[test]
    fn extension_distinta_se_reemplaza() {
        assert_eq!(
            nombre_de_archivo("inventario.csv").expect("otra extensión"),
            "inventario.xlsx"
        );
        assert_eq!(
            nombre_de_archivo("inventario.XLSX").expect("mayúsculas"),
            "inventario.xlsx"
        );
    }

    #[test]
    fn nombres_reservados_y_caracteres_invalidos() {
        for nombre in [
            "CON",
            "con.xlsx",
            "PRN",
            "AUX.txt",
            "NUL",
            "COM1",
            "COM9.xlsx",
            "LPT1",
            "LPT9.xlsx",
            "com1.XLSX",
            "CON .xlsx",
            "inven<tario",
            "a>b.xlsx",
            "C:archivo.xlsx",
            "con\"illas.xlsx",
            "tubo|nombre.xlsx",
            "cual?.xlsx",
            "asterisco*.xlsx",
            "linea\nnombre.xlsx",
            "nulo\u{0000}nombre.xlsx",
        ] {
            assert!(nombre_de_archivo(nombre).is_err(), "{nombre:?}");
        }
        assert!(nombre_de_archivo("COM10").is_ok());
        assert!(nombre_de_archivo("COM").is_ok());
        assert!(nombre_de_archivo("CONEXION").is_ok());
        assert!(nombre_de_archivo("auxiliar").is_ok());
    }

    #[test]
    fn contenido_de_cero_bytes() {
        assert!(validar_contenido(&[]).is_err());
    }

    #[test]
    fn contenido_sin_cabecera_zip() {
        let error = validar_contenido(b"esto no es excel").unwrap_err();
        assert_eq!(error, "El archivo no es un libro de Excel válido.");
        assert!(validar_contenido(b"PK\x03\x05resto").is_err());
    }

    #[test]
    fn contenido_de_mas_de_50_mb() {
        assert!(validar_contenido(b"PK\x03\x04").is_ok());
        assert!(
            validar_tamano(TAMANO_MAXIMO).is_ok(),
            "50 MB exactos sí se pueden guardar"
        );
        assert!(validar_tamano(TAMANO_MAXIMO + 1).is_err());
    }

    #[test]
    fn extension_xlsx_mayusculas_no_se_reescribe() {
        let directorio = directorio_temporal("xlsx-mayus");
        let ruta = directorio.join("marzo.XLSX");
        std::fs::write(&ruta, b"PK\x03\x04").unwrap();
        let resultado = forzar_xlsx_en_ruta(ruta.clone()).expect("ya es xlsx");
        assert_eq!(resultado, ruta);
        let _ = std::fs::remove_dir_all(&directorio);
    }

    #[test]
    fn no_sobrescribe_si_al_forzar_xlsx_ya_existe() {
        let directorio = directorio_temporal("xlsx-existe");
        let xlsx = directorio.join("informe.xlsx");
        std::fs::write(&xlsx, b"PK\x03\x04").unwrap();
        let error = forzar_xlsx_en_ruta(directorio.join("informe.csv")).unwrap_err();
        assert_eq!(
            error,
            "Ya existe un archivo con ese nombre. Elige otro nombre o escríbelo terminado en .xlsx."
        );
        let nuevo = forzar_xlsx_en_ruta(directorio.join("otro.csv")).expect("no existe");
        assert!(
            nuevo
                .extension()
                .is_some_and(|extension| extension == "xlsx")
        );
        let _ = std::fs::remove_dir_all(&directorio);
    }

    #[test]
    fn abrir_solo_acepta_la_ruta_guardada() {
        let directorio = directorio_temporal("abrir");
        let ruta = directorio.join("marzo.xlsx");
        std::fs::write(&ruta, b"PK\x03\x04").unwrap();
        let estado = ArchivosGuardados::default();
        assert!(estado.permite(&ruta).is_none());
        estado.registrar(&ruta);
        let guardada = estado.permite(&ruta).expect("ruta guardada");
        assert_eq!(guardada, std::fs::canonicalize(&ruta).unwrap());
        assert!(estado.permite(&directorio.join("otro.xlsx")).is_none());
        assert!(es_xlsx_regular(&guardada));
        assert!(!es_xlsx_regular(&directorio));
        let _ = std::fs::remove_dir_all(&directorio);
    }
}
