use std::net::IpAddr;
use std::path::PathBuf;

use clap::Parser;
use screenmapper_server::{AppState, DEFAULT_PORT, default_data_dir, serve};
use tokio::net::TcpListener;

/// See your mobile app's screens and navigation on one map.
#[derive(Parser)]
#[command(name = "screen-mapper", version)]
struct Args {
    /// Address to listen on. Anything but this machine requires a token.
    #[arg(long, env = "SCREEN_MAPPER_HOST", default_value = "127.0.0.1")]
    host: IpAddr,
    #[arg(long, env = "SCREEN_MAPPER_PORT", default_value_t = DEFAULT_PORT)]
    port: u16,
    /// Folder for the database and screenshots.
    #[arg(long, env = "SCREEN_MAPPER_DATA")]
    data: Option<PathBuf>,
    /// Secret that people and agents must send to connect. Prefer the environment variable.
    #[arg(long, env = "SCREEN_MAPPER_TOKEN", hide_env_values = true)]
    token: Option<String>,
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "warn,screenmapper_server=info".into()),
        )
        .init();
    let args = Args::parse();
    let data = args.data.unwrap_or_else(default_data_dir);
    let state = AppState::new(data.clone(), args.token)?;
    let listener = TcpListener::bind((args.host, args.port))
        .await
        .map_err(|e| format!("Could not listen on {}:{}: {e}. Try another --port", args.host, args.port))?;
    let address = listener.local_addr()?;
    println!("Screen Mapper is running at http://{address}");
    println!("MCP endpoint: http://{address}/mcp");
    println!("Data folder:  {}", data.display());

    tokio::select! {
        result = serve(listener, state) => result?,
        () = shutdown() => {}
    }
    Ok(())
}

/// Ctrl+C, or the stop signal Docker sends.
async fn shutdown() {
    #[cfg(unix)]
    {
        use tokio::signal::unix::{SignalKind, signal};
        if let Ok(mut terminate) = signal(SignalKind::terminate()) {
            tokio::select! {
                _ = tokio::signal::ctrl_c() => {}
                _ = terminate.recv() => {}
            }
            return;
        }
    }
    let _ = tokio::signal::ctrl_c().await;
}
