mod archivos;
mod enlaces;
mod info;

use tauri::Manager;

fn enfocar_ventana_principal(aplicacion: &tauri::AppHandle) {
    if let Some(ventana) = aplicacion.get_webview_window("main") {
        let _ = ventana.unminimize();
        let _ = ventana.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Tiene que ir primero: la segunda instancia se cierra antes del resto del arranque.
        .plugin(tauri_plugin_single_instance::init(
            |aplicacion, _argumentos, _directorio| {
                enfocar_ventana_principal(aplicacion);
            },
        ))
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(archivos::ArchivosGuardados::default())
        .invoke_handler(tauri::generate_handler![
            archivos::guardar_archivo,
            archivos::abrir_archivo_guardado,
            enlaces::abrir_comprobante,
            info::info_app,
        ])
        .setup(|aplicacion| {
            if cfg!(debug_assertions) {
                aplicacion.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("No se pudo iniciar la aplicación");
}
