use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;
use url::Url;

const MENSAJE_ENLACE: &str = "Ese enlace no es una foto de comprobante.";
const PREFIJO_RUTA: &str = "/storage/v1/object/sign/comprobantes/";
const SUFIJO_HOST: &str = ".supabase.co";

/// Acepta solo una URL firmada de Storage. El host y la ruta salen de la URL
/// parseada, no del texto tal como llegó.
pub fn validar_enlace_comprobante(url: &str) -> Result<(), String> {
    let analizada = Url::parse(url).map_err(|_| MENSAJE_ENLACE.to_string())?;
    if analizada.scheme() != "https" {
        return Err(MENSAJE_ENLACE.to_string());
    }
    if !analizada.username().is_empty() || analizada.password().is_some() {
        return Err(MENSAJE_ENLACE.to_string());
    }
    let Some(host) = analizada.host_str() else {
        return Err(MENSAJE_ENLACE.to_string());
    };
    if !host.ends_with(SUFIJO_HOST) || !analizada.path().starts_with(PREFIJO_RUTA) {
        return Err(MENSAJE_ENLACE.to_string());
    }
    Ok(())
}

#[tauri::command]
pub fn abrir_comprobante(aplicacion: AppHandle, url: String) -> Result<(), String> {
    validar_enlace_comprobante(&url)?;
    aplicacion
        .opener()
        .open_url(url, None::<&str>)
        .map_err(|_| "No se pudo abrir el comprobante.".to_string())
}

#[cfg(test)]
mod pruebas {
    use super::validar_enlace_comprobante;

    const VALIDA: &str =
        "https://proyecto.supabase.co/storage/v1/object/sign/comprobantes/foto.jpg?token=abc";

    #[test]
    fn url_valida() {
        assert!(validar_enlace_comprobante(VALIDA).is_ok());
    }

    #[test]
    fn rechaza_http() {
        let url = VALIDA.replacen("https://", "http://", 1);
        assert_eq!(
            validar_enlace_comprobante(&url).unwrap_err(),
            super::MENSAJE_ENLACE
        );
    }

    #[test]
    fn rechaza_otro_host() {
        let url = "https://ejemplo.com/storage/v1/object/sign/comprobantes/foto.jpg";
        assert!(validar_enlace_comprobante(url).is_err());
    }

    #[test]
    fn rechaza_host_disfrazado_en_la_ruta() {
        let url = "https://atacante.com/x.supabase.co/storage/v1/object/sign/comprobantes/foto.jpg";
        assert!(validar_enlace_comprobante(url).is_err());
    }

    #[test]
    fn rechaza_usuario_y_contrasena() {
        let url = "https://usuario:clave@proyecto.supabase.co/storage/v1/object/sign/comprobantes/foto.jpg";
        assert!(validar_enlace_comprobante(url).is_err());
        let solo_usuario =
            "https://usuario@proyecto.supabase.co/storage/v1/object/sign/comprobantes/foto.jpg";
        assert!(validar_enlace_comprobante(solo_usuario).is_err());
    }

    #[test]
    fn rechaza_ruta_fuera_de_comprobantes() {
        let url = "https://proyecto.supabase.co/storage/v1/object/public/otra/foto.jpg";
        assert!(validar_enlace_comprobante(url).is_err());
        let sin_barra_final = "https://proyecto.supabase.co/storage/v1/object/sign/comprobantes";
        assert!(validar_enlace_comprobante(sin_barra_final).is_err());
    }
}
