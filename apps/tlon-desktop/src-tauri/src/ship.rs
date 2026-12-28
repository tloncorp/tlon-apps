use std::{collections::HashMap, sync::Mutex, time::Duration};

use keyring::Entry;
use reqwest::{Client, Method, RequestBuilder, Url, header, redirect};
use serde::{Deserialize, Serialize};
use tauri::{
    State,
    ipc::{Channel, InvokeResponseBody},
};
use tokio::sync::oneshot;

pub struct Ship {
    client: Client,
    session: Mutex<Option<Session>>,
    requests: Mutex<HashMap<u32, oneshot::Sender<()>>>,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Account {
    ship: String,
    ship_url: String,
}

// Only Account crosses IPC. The access code is never persisted.
#[derive(Deserialize, Serialize)]
struct Session {
    account: Account,
    cookie: String,
}

impl Ship {
    pub fn new() -> reqwest::Result<Self> {
        Ok(Self {
            client: Client::builder()
                .redirect(redirect::Policy::none())
                .connect_timeout(Duration::from_secs(30))
                .build()?,
            session: Mutex::default(),
            requests: Mutex::default(),
        })
    }

    fn replace(&self, session: Option<Session>) -> Option<Account> {
        let mut current = self.session.lock().unwrap();
        // Dropping the senders also cancels the previous page's SSE streams.
        self.requests.lock().unwrap().clear();
        *current = session;
        current.as_ref().map(|s| s.account.clone())
    }
}

fn keyring() -> Result<Entry, String> {
    let name = if cfg!(debug_assertions) {
        "dev-session"
    } else {
        "session"
    };
    Entry::new("io.tlon.desktop", name).map_err(keyring_error)
}

fn keyring_error(error: keyring::Error) -> String {
    format!("Could not access the system credential store: {error}")
}

#[tauri::command(async)]
pub fn restore_session(state: State<'_, Ship>) -> Result<Option<Account>, String> {
    let session = match keyring()?.get_password() {
        Ok(json) => Some(serde_json::from_str(&json).map_err(|_| "Invalid saved session")?),
        Err(keyring::Error::NoEntry) => None,
        Err(e) => return Err(keyring_error(e)),
    };
    Ok(state.replace(session))
}

#[tauri::command(async)]
pub fn logout(state: State<'_, Ship>) -> Result<(), String> {
    match keyring()?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => (),
        Err(e) => return Err(keyring_error(e)),
    }
    state.replace(None);
    Ok(())
}

fn ship_url(value: &str) -> Result<Url, String> {
    let url = Url::parse(value).map_err(|_| "Invalid ship URL")?;
    if !matches!(url.scheme(), "http" | "https")
        || !url.username().is_empty()
        || url.password().is_some()
    {
        return Err("Invalid ship URL".into());
    }
    Ok(url)
}

async fn authenticate(client: &Client, url: &str, code: &str) -> Result<Session, String> {
    let origin = ship_url(url)?.origin().ascii_serialization();
    let response = client
        .post(format!("{origin}/~/login"))
        .header(header::ORIGIN, &origin)
        .form(&[("password", code)])
        .timeout(Duration::from_secs(30))
        .send()
        .await
        .map_err(|_| "Could not connect to your ship. Check the URL and your connection.")?;
    if !response.status().is_success() {
        return Err("Failed to authenticate. Is your access code correct?".into());
    }

    for value in response.headers().get_all(header::SET_COOKIE) {
        let Ok(value) = value.to_str() else { continue };
        let cookie = value.split(';').next().unwrap().trim();
        if let Some((ship, token)) = cookie
            .strip_prefix("urbauth-~")
            .and_then(|s| s.split_once('='))
            && !token.is_empty()
            && !ship.is_empty()
            && ship.bytes().all(|c| c.is_ascii_lowercase() || c == b'-')
        {
            return Ok(Session {
                account: Account {
                    ship: format!("~{ship}"),
                    ship_url: origin,
                },
                cookie: cookie.to_owned(),
            });
        }
    }
    Err("No authentication cookie received from your ship.".into())
}

#[tauri::command]
pub async fn login(
    state: State<'_, Ship>,
    ship_url: String,
    access_code: String,
) -> Result<Account, String> {
    let session = authenticate(&state.client, &ship_url, &access_code).await?;
    let json = serde_json::to_string(&session).map_err(|e| e.to_string())?;
    keyring()?.set_password(&json).map_err(keyring_error)?;
    let account = session.account.clone();
    state.replace(Some(session));
    Ok(account)
}

#[derive(Deserialize)]
pub struct ShipRequest {
    url: String,
    method: String,
    headers: HashMap<String, String>,
    body: Option<String>,
}

impl ShipRequest {
    fn build(self, client: &Client, session: &Session) -> Result<RequestBuilder, String> {
        let url = ship_url(&self.url)?;
        if url.origin().ascii_serialization() != session.account.ship_url {
            return Err("Request is outside the signed-in ship".into());
        }
        let method = Method::from_bytes(self.method.as_bytes()).map_err(|e| e.to_string())?;
        let mut builder = client
            .request(method, url)
            .header(header::COOKIE, &session.cookie)
            .header(header::ORIGIN, &session.account.ship_url);
        for (key, value) in self.headers {
            if matches!(
                key.as_str(),
                "accept" | "content-type" | "last-event-id" | "x-channel-format"
            ) {
                builder = builder.header(key, value);
            }
        }
        if let Some(body) = self.body {
            builder = builder.body(body);
        }
        Ok(builder)
    }
}

// Keep HTTP metadata, binary body chunks and EOF on one ordered IPC channel.
// Eyre's event stream stays open for the lifetime of the subscription.
async fn stream(builder: RequestBuilder, events: Channel) -> Result<(), String> {
    let mut response = builder
        .send()
        .await
        .map_err(|e| e.without_url().to_string())?;
    let headers: HashMap<_, _> = response
        .headers()
        .iter()
        .filter(|(k, _)| *k != header::SET_COOKIE)
        .filter_map(|(k, v)| Some((k.as_str(), v.to_str().ok()?)))
        .collect();
    let head = serde_json::json!({
        "status": response.status().as_u16(),
        "statusText": response.status().canonical_reason().unwrap_or(""),
        "headers": headers,
    });
    events
        .send(InvokeResponseBody::Json(head.to_string()))
        .map_err(|e| e.to_string())?;
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|e| e.without_url().to_string())?
    {
        events
            .send(InvokeResponseBody::Raw(chunk.to_vec()))
            .map_err(|e| e.to_string())?;
    }
    events
        .send(InvokeResponseBody::Json("null".into()))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn ship_request(
    state: State<'_, Ship>,
    request: ShipRequest,
    events: Channel,
) -> Result<(), String> {
    let id = events.id();
    let (cancel, cancelled) = oneshot::channel();
    let builder = {
        let session = state.session.lock().unwrap();
        let builder = request.build(&state.client, session.as_ref().ok_or("No active session")?)?;
        state.requests.lock().unwrap().insert(id, cancel);
        builder
    };
    let result = tokio::select! {
        result = stream(builder, events) => result,
        _ = cancelled => return Err("Request cancelled".into()),
    };
    state.requests.lock().unwrap().remove(&id);
    result
}

#[tauri::command]
pub fn cancel_request(state: State<'_, Ship>, id: u32) {
    state.requests.lock().unwrap().remove(&id);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_signed_in_origin_gets_the_cookie() {
        let session = Session {
            account: Account {
                ship: "~zod".into(),
                ship_url: "https://ship.example".into(),
            },
            cookie: "urbauth-~zod=test".into(),
        };
        let client = Client::new();
        let request = |url: &str| {
            ShipRequest {
                url: url.into(),
                method: "GET".into(),
                headers: HashMap::from([
                    ("host".into(), "another.example".into()),
                    ("cookie".into(), "other=1".into()),
                    ("last-event-id".into(), "12".into()),
                ]),
                body: None,
            }
            .build(&client, &session)
        };
        for url in [
            "https://ship.example.evil.test/",
            "https://ship.example@evil.test/",
            "https://ship.example:444/",
            "http://ship.example/",
            "file:///tmp/input",
        ] {
            assert!(request(url).is_err());
        }
        let ok = request("https://ship.example:443/~/channel/1")
            .unwrap()
            .build()
            .unwrap();
        assert_eq!(ok.headers()[header::COOKIE], session.cookie);
        assert_eq!(ok.headers()["last-event-id"], "12");
        assert!(!ok.headers().contains_key(header::HOST));
    }

    #[tokio::test]
    async fn login_uses_the_auth_cookie_and_keeps_it_out_of_ipc() {
        use std::{
            io::{BufRead, BufReader, Read, Write},
            net::TcpListener,
        };
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        let server = std::thread::spawn(move || {
            let (mut conn, _) = listener.accept().unwrap();
            let mut request = BufReader::new(&conn);
            let mut line = String::new();
            request.read_line(&mut line).unwrap();
            assert!(line.starts_with("POST /~/login "));
            while line != "\r\n" {
                line.clear();
                assert_ne!(request.read_line(&mut line).unwrap(), 0);
            }
            let mut body = [0; 13];
            request.read_exact(&mut body).unwrap();
            assert_eq!(&body, b"password=test");
            conn.write_all(b"HTTP/1.1 200 OK\r\nSet-Cookie: other=one\r\nSet-Cookie: urbauth-~zod=test; Path=/; HttpOnly\r\nContent-Length: 0\r\n\r\n").unwrap();
        });
        let state = Ship::new().unwrap();
        let session = authenticate(&state.client, &url, "test").await.unwrap();
        server.join().unwrap();
        assert_eq!(session.cookie, "urbauth-~zod=test");
        let (tx, mut rx) = oneshot::channel();
        state.requests.lock().unwrap().insert(1, tx);
        let account = state.replace(Some(session));
        assert_eq!(
            serde_json::to_value(account).unwrap(),
            serde_json::json!({"ship":"~zod","shipUrl":url})
        );
        assert!(matches!(
            rx.try_recv(),
            Err(oneshot::error::TryRecvError::Closed)
        ));
    }
}
