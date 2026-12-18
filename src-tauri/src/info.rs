use serde::Serialize;
use tauri::AppHandle;

#[derive(Debug, Serialize)]
pub struct InfoApp {
    version: String,
    plataforma: String,
}

#[tauri::command]
pub fn info_app(aplicacion: AppHandle) -> InfoApp {
    InfoApp {
        version: aplicacion.package_info().version.to_string(),
        plataforma: std::env::consts::OS.to_string(),
    }
}
