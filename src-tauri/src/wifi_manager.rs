use serde::Serialize;

#[cfg(windows)]
use std::os::windows::process::CommandExt;
#[cfg(windows)]
use std::process::Command;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[derive(Debug, Clone, Serialize)]
pub struct WifiNetworkItem {
    pub ssid: String,
    pub signal: u32,
    pub secured: bool,
    pub connected: bool,
    pub auth: String,
}

#[derive(Debug, Clone, Serialize, Default)]
pub struct WifiSignalSnapshot {
    pub radio_on: bool,
    pub connected: bool,
    pub signal: u8,
}

#[derive(Debug, Clone, Serialize)]
pub struct WifiStatus {
    pub radio_on: bool,
    pub connected: bool,
    pub ssid: String,
    pub signal: u32,
    pub secured: bool,
    pub auth: String,
    pub networks: Vec<WifiNetworkItem>,
}

impl Default for WifiStatus {
    fn default() -> Self {
        Self {
            radio_on: false,
            connected: false,
            ssid: String::new(),
            signal: 0,
            secured: false,
            auth: String::new(),
            networks: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Default)]
pub struct ParsedInterface {
    pub radio_on: bool,
    pub connected: bool,
    pub ssid: String,
    pub signal: u32,
    pub auth: String,
    pub secured: bool,
}

fn is_auth_secured(auth: &str) -> bool {
    let l = auth.trim().to_lowercase();
    !l.is_empty() && !l.contains("open") && !l.contains("none")
}

pub fn parse_netsh_interfaces(output: &str) -> ParsedInterface {
    let mut info = ParsedInterface::default();
    let mut has_interface = false;
    let mut radio_disabled = false;

    for raw in output.lines() {
        let line = raw.trim();
        let lower = line.to_lowercase();

        if lower.starts_with("name") && line.contains(':') {
            has_interface = true;
            continue;
        }
        if lower.contains("software off") || lower.contains("hardware off") {
            radio_disabled = true;
            continue;
        }
        let Some((k_raw, v_raw)) = line.split_once(':') else {
            continue;
        };
        let key = k_raw.trim().to_lowercase();
        let val = v_raw.trim();

        match key.as_str() {
            "state" => {
                let vl = val.to_lowercase();
                if vl == "connected" {
                    info.connected = true;
                } else if vl.contains("disabled") {
                    radio_disabled = true;
                }
            }
            "ssid" => {
                if !val.is_empty() && info.ssid.is_empty() {
                    info.ssid = val.to_string();
                }
            }
            "signal" => {
                let digits: String = val.chars().filter(|c| c.is_ascii_digit()).collect();
                if let Ok(n) = digits.parse::<u32>() {
                    info.signal = n.min(100);
                }
            }
            "authentication" => {
                if info.auth.is_empty() {
                    info.auth = val.to_string();
                    info.secured = is_auth_secured(val);
                }
            }
            "radio status" => {
                if val.to_lowercase().contains("off") {
                    radio_disabled = true;
                }
            }
            _ => {}
        }
    }

    info.radio_on = has_interface && !radio_disabled;
    if !info.connected {
        info.ssid.clear();
        info.signal = 0;
    }
    info
}

pub fn parse_netsh_networks(output: &str, connected_ssid: &str) -> Vec<WifiNetworkItem> {
    let mut map: std::collections::HashMap<String, WifiNetworkItem> =
        std::collections::HashMap::new();
    let mut cur_ssid: Option<String> = None;
    let mut cur_auth = String::new();
    let mut cur_signal: u32 = 0;

    let flush = |ssid_opt: &mut Option<String>,
                 auth: &mut String,
                 signal: &mut u32,
                 map: &mut std::collections::HashMap<String, WifiNetworkItem>| {
        if let Some(ssid) = ssid_opt.take() {
            let trimmed = ssid.trim().to_string();
            if !trimmed.is_empty() {
                let secured = is_auth_secured(auth);
                let is_conn = !connected_ssid.is_empty() && trimmed == connected_ssid;
                let entry = map.entry(trimmed.clone()).or_insert_with(|| WifiNetworkItem {
                    ssid: trimmed,
                    signal: *signal,
                    secured,
                    connected: is_conn,
                    auth: auth.trim().to_string(),
                });
                if *signal > entry.signal {
                    entry.signal = *signal;
                }
                if secured {
                    entry.secured = true;
                }
                if entry.auth.is_empty() && !auth.trim().is_empty() {
                    entry.auth = auth.trim().to_string();
                }
                if is_conn {
                    entry.connected = true;
                }
            }
        }
        auth.clear();
        *signal = 0;
    };

    for raw in output.lines() {
        let line = raw.trim();
        let Some((k_raw, v_raw)) = line.split_once(':') else {
            continue;
        };
        let key = k_raw.trim().to_lowercase();
        let val = v_raw.trim();

        // "SSID 1 : NEW SALSA" (skip "BSSID 1 : ...")
        if key.starts_with("ssid") && !key.starts_with("bssid") {
            flush(&mut cur_ssid, &mut cur_auth, &mut cur_signal, &mut map);
            if !val.is_empty() {
                cur_ssid = Some(val.to_string());
            }
        } else if key == "authentication" {
            cur_auth = val.to_string();
        } else if key == "signal" {
            let digits: String = val.chars().filter(|c| c.is_ascii_digit()).collect();
            if let Ok(n) = digits.parse::<u32>() {
                let clamped = n.min(100);
                if clamped > cur_signal {
                    cur_signal = clamped;
                }
            }
        }
    }
    flush(&mut cur_ssid, &mut cur_auth, &mut cur_signal, &mut map);

    let mut list: Vec<WifiNetworkItem> = map.into_values().collect();
    list.sort_by(|a, b| {
        b.connected
            .cmp(&a.connected)
            .then_with(|| b.signal.cmp(&a.signal))
            .then_with(|| a.ssid.to_lowercase().cmp(&b.ssid.to_lowercase()))
    });
    list
}

fn xml_escape(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}

pub fn build_wlan_profile_xml(ssid: &str, password: &str, hidden: bool) -> String {
    let ssid_esc = xml_escape(ssid);
    let non_broadcast = if hidden { "true" } else { "false" };
    if password.is_empty() {
        format!(
            r#"<?xml version="1.0"?>
<WLANProfile xmlns="http://www.microsoft.com/networking/WLAN/profile/v1">
    <name>{ssid_esc}</name>
    <SSIDConfig>
        <SSID>
            <name>{ssid_esc}</name>
        </SSID>
        <nonBroadcast>{non_broadcast}</nonBroadcast>
    </SSIDConfig>
    <connectionType>ESS</connectionType>
    <connectionMode>auto</connectionMode>
    <MSM>
        <security>
            <authEncryption>
                <authentication>open</authentication>
                <encryption>none</encryption>
                <useOneX>false</useOneX>
            </authEncryption>
        </security>
    </MSM>
</WLANProfile>"#
        )
    } else {
        let pass_esc = xml_escape(password);
        format!(
            r#"<?xml version="1.0"?>
<WLANProfile xmlns="http://www.microsoft.com/networking/WLAN/profile/v1">
    <name>{ssid_esc}</name>
    <SSIDConfig>
        <SSID>
            <name>{ssid_esc}</name>
        </SSID>
        <nonBroadcast>{non_broadcast}</nonBroadcast>
    </SSIDConfig>
    <connectionType>ESS</connectionType>
    <connectionMode>auto</connectionMode>
    <MSM>
        <security>
            <authEncryption>
                <authentication>WPA2PSK</authentication>
                <encryption>AES</encryption>
                <useOneX>false</useOneX>
            </authEncryption>
            <sharedKey>
                <keyType>passPhrase</keyType>
                <protected>false</protected>
                <keyMaterial>{pass_esc}</keyMaterial>
            </sharedKey>
        </security>
    </MSM>
</WLANProfile>"#
        )
    }
}

#[cfg(windows)]
fn run_netsh(args: &[&str]) -> Result<String, String> {
    let out = Command::new("netsh.exe")
        .args(args)
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("failed to run netsh: {e}"))?;
    let stdout = String::from_utf8_lossy(&out.stdout).to_string();
    let stderr = String::from_utf8_lossy(&out.stderr).to_string();
    if out.status.success() {
        Ok(stdout)
    } else {
        let msg = if !stdout.trim().is_empty() {
            stdout.trim().to_string()
        } else {
            stderr.trim().to_string()
        };
        Err(msg)
    }
}

pub fn dedup_and_sort_networks(raw: Vec<WifiNetworkItem>, connected_ssid: &str) -> Vec<WifiNetworkItem> {
    let mut map: std::collections::HashMap<String, WifiNetworkItem> =
        std::collections::HashMap::new();
    for item in raw {
        let trimmed = item.ssid.trim().to_string();
        if trimmed.is_empty() {
            continue;
        }
        let is_conn = item.connected || (!connected_ssid.is_empty() && trimmed == connected_ssid);
        map.entry(trimmed.clone())
            .and_modify(|entry| {
                if item.signal > entry.signal {
                    entry.signal = item.signal;
                }
                if item.secured {
                    entry.secured = true;
                }
                if entry.auth.is_empty() && !item.auth.is_empty() {
                    entry.auth = item.auth.clone();
                }
                if is_conn {
                    entry.connected = true;
                }
            })
            .or_insert(WifiNetworkItem {
                ssid: trimmed,
                signal: item.signal.min(100),
                secured: item.secured,
                connected: is_conn,
                auth: item.auth,
            });
    }
    let mut list: Vec<WifiNetworkItem> = map.into_values().collect();
    list.sort_by(|a, b| {
        b.connected
            .cmp(&a.connected)
            .then_with(|| b.signal.cmp(&a.signal))
            .then_with(|| a.ssid.to_lowercase().cmp(&b.ssid.to_lowercase()))
    });
    list
}

#[cfg(windows)]
fn dot11_auth_label(auth: windows::Win32::NetworkManagement::WiFi::DOT11_AUTH_ALGORITHM) -> String {
    use windows::Win32::NetworkManagement::WiFi::{
        DOT11_AUTH_ALGO_80211_OPEN, DOT11_AUTH_ALGO_80211_SHARED_KEY, DOT11_AUTH_ALGO_RSNA,
        DOT11_AUTH_ALGO_RSNA_PSK, DOT11_AUTH_ALGO_WPA, DOT11_AUTH_ALGO_WPA3,
        DOT11_AUTH_ALGO_WPA3_SAE, DOT11_AUTH_ALGO_WPA_PSK,
    };
    if auth == DOT11_AUTH_ALGO_WPA3_SAE || auth == DOT11_AUTH_ALGO_WPA3 {
        "WPA3-Personal".to_string()
    } else if auth == DOT11_AUTH_ALGO_RSNA_PSK || auth == DOT11_AUTH_ALGO_RSNA {
        "WPA2-Personal".to_string()
    } else if auth == DOT11_AUTH_ALGO_WPA_PSK || auth == DOT11_AUTH_ALGO_WPA {
        "WPA-Personal".to_string()
    } else if auth == DOT11_AUTH_ALGO_80211_SHARED_KEY {
        "WEP".to_string()
    } else if auth == DOT11_AUTH_ALGO_80211_OPEN {
        "Open".to_string()
    } else {
        "Secured".to_string()
    }
}

#[cfg(windows)]
fn ssid_bytes_to_string(len: u32, buf: &[u8]) -> String {
    let n = (len as usize).min(buf.len());
    String::from_utf8_lossy(&buf[..n]).trim().to_string()
}

#[cfg(windows)]
pub fn trigger_wifi_scan() -> Result<(), String> {
    use std::ffi::c_void;
    use windows::Win32::Foundation::{ERROR_SUCCESS, HANDLE};
    use windows::Win32::NetworkManagement::WiFi::{
        WlanCloseHandle, WlanEnumInterfaces, WlanFreeMemory, WlanOpenHandle, WlanScan,
        WLAN_INTERFACE_INFO_LIST,
    };

    unsafe {
        let mut neg: u32 = 0;
        let mut handle = HANDLE::default();
        let rc = WlanOpenHandle(2, None, &mut neg, &mut handle);
        if rc != ERROR_SUCCESS.0 {
            return Err(format!("WlanOpenHandle failed ({rc})"));
        }

        let mut list_ptr: *mut WLAN_INTERFACE_INFO_LIST = std::ptr::null_mut();
        let rc_enum = WlanEnumInterfaces(handle, None, &mut list_ptr);
        if rc_enum != ERROR_SUCCESS.0 || list_ptr.is_null() {
            let _ = WlanCloseHandle(handle, None);
            return Err(format!("WlanEnumInterfaces failed ({rc_enum})"));
        }

        let count = (*list_ptr).dwNumberOfItems as usize;
        let ifaces = std::slice::from_raw_parts((*list_ptr).InterfaceInfo.as_ptr(), count);
        let mut scanned = 0u32;
        for iface in ifaces {
            if WlanScan(handle, &iface.InterfaceGuid, None, None, None) == ERROR_SUCCESS.0 {
                scanned += 1;
            }
        }
        WlanFreeMemory(list_ptr as *const c_void);
        let _ = WlanCloseHandle(handle, None);

        if scanned > 0 || count == 0 {
            Ok(())
        } else {
            Err("WlanScan failed on all Wi-Fi interfaces".to_string())
        }
    }
}

#[cfg(not(windows))]
pub fn trigger_wifi_scan() -> Result<(), String> {
    Err("Wi-Fi scan is Windows-only".to_string())
}

#[cfg(windows)]
fn query_wlan_status_native() -> Option<WifiStatus> {
    use std::ffi::c_void;
    use windows::Win32::Foundation::{ERROR_SUCCESS, HANDLE};
    use windows::Win32::NetworkManagement::WiFi::{
        dot11_radio_state_on, wlan_interface_state_connected, wlan_intf_opcode_current_connection,
        wlan_intf_opcode_radio_state, WlanCloseHandle, WlanEnumInterfaces, WlanFreeMemory,
        WlanGetAvailableNetworkList, WlanOpenHandle, WlanQueryInterface,
        WLAN_AVAILABLE_NETWORK_CONNECTED, WLAN_AVAILABLE_NETWORK_INCLUDE_ALL_MANUAL_HIDDEN_PROFILES,
        WLAN_AVAILABLE_NETWORK_LIST, WLAN_CONNECTION_ATTRIBUTES, WLAN_INTERFACE_INFO_LIST,
        WLAN_RADIO_STATE,
    };

    unsafe {
        let mut neg: u32 = 0;
        let mut handle = HANDLE::default();
        if WlanOpenHandle(2, None, &mut neg, &mut handle) != ERROR_SUCCESS.0 {
            return None;
        }

        let mut list_ptr: *mut WLAN_INTERFACE_INFO_LIST = std::ptr::null_mut();
        if WlanEnumInterfaces(handle, None, &mut list_ptr) != ERROR_SUCCESS.0 || list_ptr.is_null()
        {
            let _ = WlanCloseHandle(handle, None);
            return None;
        }

        let mut status = WifiStatus::default();
        let mut raw_networks: Vec<WifiNetworkItem> = Vec::new();
        let count = (*list_ptr).dwNumberOfItems as usize;
        let ifaces = std::slice::from_raw_parts((*list_ptr).InterfaceInfo.as_ptr(), count);

        for iface in ifaces {
            // 1. Radio state (on / off)
            let mut radio_size: u32 = 0;
            let mut radio_ptr: *mut c_void = std::ptr::null_mut();
            let mut iface_radio_on = true;
            if WlanQueryInterface(
                handle,
                &iface.InterfaceGuid,
                wlan_intf_opcode_radio_state,
                None,
                &mut radio_size,
                &mut radio_ptr,
                None,
            ) == ERROR_SUCCESS.0
                && !radio_ptr.is_null()
            {
                let rs = &*(radio_ptr as *const WLAN_RADIO_STATE);
                let phy_n = (rs.dwNumberOfPhys as usize).min(rs.PhyRadioState.len());
                if phy_n > 0 {
                    iface_radio_on = rs.PhyRadioState[..phy_n].iter().any(|phy| {
                        phy.dot11SoftwareRadioState == dot11_radio_state_on
                            && phy.dot11HardwareRadioState == dot11_radio_state_on
                    });
                }
                WlanFreeMemory(radio_ptr as *const c_void);
            }
            if iface_radio_on {
                status.radio_on = true;
            }

            // 2. Current connection & live signal quality
            if iface.isState == wlan_interface_state_connected {
                let mut conn_size: u32 = 0;
                let mut conn_ptr: *mut c_void = std::ptr::null_mut();
                if WlanQueryInterface(
                    handle,
                    &iface.InterfaceGuid,
                    wlan_intf_opcode_current_connection,
                    None,
                    &mut conn_size,
                    &mut conn_ptr,
                    None,
                ) == ERROR_SUCCESS.0
                    && !conn_ptr.is_null()
                {
                    let ca = &*(conn_ptr as *const WLAN_CONNECTION_ATTRIBUTES);
                    if ca.isState == wlan_interface_state_connected {
                        let assoc = &ca.wlanAssociationAttributes;
                        let sec = &ca.wlanSecurityAttributes;
                        let ssid = ssid_bytes_to_string(
                            assoc.dot11Ssid.uSSIDLength,
                            &assoc.dot11Ssid.ucSSID,
                        );
                        if !status.connected && !ssid.is_empty() {
                            status.connected = true;
                            status.ssid = ssid;
                            status.signal = assoc.wlanSignalQuality.min(100);
                            status.secured = sec.bSecurityEnabled.as_bool();
                            status.auth = dot11_auth_label(sec.dot11AuthAlgorithm);
                        }
                    }
                    WlanFreeMemory(conn_ptr as *const c_void);
                }
            }

            // 3. Available networks list (exact Windows Settings source!)
            if iface_radio_on {
                let mut net_ptr: *mut WLAN_AVAILABLE_NETWORK_LIST = std::ptr::null_mut();
                if WlanGetAvailableNetworkList(
                    handle,
                    &iface.InterfaceGuid,
                    WLAN_AVAILABLE_NETWORK_INCLUDE_ALL_MANUAL_HIDDEN_PROFILES,
                    None,
                    &mut net_ptr,
                ) == ERROR_SUCCESS.0
                    && !net_ptr.is_null()
                {
                    let nc = (*net_ptr).dwNumberOfItems as usize;
                    let nets = std::slice::from_raw_parts((*net_ptr).Network.as_ptr(), nc);
                    for n in nets {
                        let ssid =
                            ssid_bytes_to_string(n.dot11Ssid.uSSIDLength, &n.dot11Ssid.ucSSID);
                        if ssid.is_empty() {
                            continue;
                        }
                        let is_conn = (n.dwFlags & WLAN_AVAILABLE_NETWORK_CONNECTED) != 0;
                        raw_networks.push(WifiNetworkItem {
                            ssid,
                            signal: n.wlanSignalQuality.min(100),
                            secured: n.bSecurityEnabled.as_bool(),
                            connected: is_conn,
                            auth: dot11_auth_label(n.dot11DefaultAuthAlgorithm),
                        });
                    }
                    WlanFreeMemory(net_ptr as *const c_void);
                }
            }
        }

        WlanFreeMemory(list_ptr as *const c_void);
        let _ = WlanCloseHandle(handle, None);

        status.networks = dedup_and_sort_networks(raw_networks, &status.ssid);
        Some(status)
    }
}

#[cfg(windows)]
pub fn get_wifi_signal_snapshot() -> WifiSignalSnapshot {
    use std::ffi::c_void;
    use windows::Win32::Foundation::{ERROR_SUCCESS, HANDLE};
    use windows::Win32::NetworkManagement::WiFi::{
        dot11_radio_state_on, wlan_interface_state_connected, wlan_intf_opcode_current_connection,
        wlan_intf_opcode_radio_state, WlanCloseHandle, WlanEnumInterfaces, WlanFreeMemory,
        WlanOpenHandle, WlanQueryInterface, WLAN_CONNECTION_ATTRIBUTES, WLAN_INTERFACE_INFO_LIST,
        WLAN_RADIO_STATE,
    };

    unsafe {
        let mut neg: u32 = 0;
        let mut handle = HANDLE::default();
        if WlanOpenHandle(2, None, &mut neg, &mut handle) == ERROR_SUCCESS.0 {
            let mut list_ptr: *mut WLAN_INTERFACE_INFO_LIST = std::ptr::null_mut();
            if WlanEnumInterfaces(handle, None, &mut list_ptr) == ERROR_SUCCESS.0
                && !list_ptr.is_null()
            {
                let mut snap = WifiSignalSnapshot::default();
                let count = (*list_ptr).dwNumberOfItems as usize;
                let ifaces = std::slice::from_raw_parts((*list_ptr).InterfaceInfo.as_ptr(), count);
                for iface in ifaces {
                    let mut radio_size: u32 = 0;
                    let mut radio_ptr: *mut c_void = std::ptr::null_mut();
                    let mut iface_radio_on = true;
                    if WlanQueryInterface(
                        handle,
                        &iface.InterfaceGuid,
                        wlan_intf_opcode_radio_state,
                        None,
                        &mut radio_size,
                        &mut radio_ptr,
                        None,
                    ) == ERROR_SUCCESS.0
                        && !radio_ptr.is_null()
                    {
                        let rs = &*(radio_ptr as *const WLAN_RADIO_STATE);
                        let phy_n = (rs.dwNumberOfPhys as usize).min(rs.PhyRadioState.len());
                        if phy_n > 0 {
                            iface_radio_on = rs.PhyRadioState[..phy_n].iter().any(|phy| {
                                phy.dot11SoftwareRadioState == dot11_radio_state_on
                                    && phy.dot11HardwareRadioState == dot11_radio_state_on
                            });
                        }
                        WlanFreeMemory(radio_ptr as *const c_void);
                    }
                    if iface_radio_on {
                        snap.radio_on = true;
                    }
                    if iface.isState == wlan_interface_state_connected {
                        let mut conn_size: u32 = 0;
                        let mut conn_ptr: *mut c_void = std::ptr::null_mut();
                        if WlanQueryInterface(
                            handle,
                            &iface.InterfaceGuid,
                            wlan_intf_opcode_current_connection,
                            None,
                            &mut conn_size,
                            &mut conn_ptr,
                            None,
                        ) == ERROR_SUCCESS.0
                            && !conn_ptr.is_null()
                        {
                            let ca = &*(conn_ptr as *const WLAN_CONNECTION_ATTRIBUTES);
                            if ca.isState == wlan_interface_state_connected {
                                snap.connected = true;
                                snap.signal = ca.wlanAssociationAttributes.wlanSignalQuality.min(100) as u8;
                            }
                            WlanFreeMemory(conn_ptr as *const c_void);
                        }
                    }
                }
                WlanFreeMemory(list_ptr as *const c_void);
                let _ = WlanCloseHandle(handle, None);
                return snap;
            }
            let _ = WlanCloseHandle(handle, None);
        }
    }

    let iface_out = run_netsh(&["wlan", "show", "interfaces"]).unwrap_or_default();
    let parsed = parse_netsh_interfaces(&iface_out);
    WifiSignalSnapshot {
        radio_on: parsed.radio_on,
        connected: parsed.connected,
        signal: parsed.signal.min(100) as u8,
    }
}

#[cfg(not(windows))]
pub fn get_wifi_signal_snapshot() -> WifiSignalSnapshot {
    WifiSignalSnapshot::default()
}

#[cfg(windows)]
pub fn get_wifi_status() -> WifiStatus {
    if let Some(status) = query_wlan_status_native() {
        return status;
    }

    let iface_out = run_netsh(&["wlan", "show", "interfaces"]).unwrap_or_default();
    let parsed = parse_netsh_interfaces(&iface_out);

    let networks = if parsed.radio_on {
        let net_out = run_netsh(&["wlan", "show", "networks", "mode=bssid"]).unwrap_or_default();
        parse_netsh_networks(&net_out, &parsed.ssid)
    } else {
        Vec::new()
    };

    let mut auth = parsed.auth;
    let mut secured = parsed.secured;
    if parsed.connected && !parsed.ssid.is_empty() {
        if let Some(found) = networks.iter().find(|n| n.ssid == parsed.ssid) {
            if auth.is_empty() && !found.auth.is_empty() {
                auth = found.auth.clone();
            }
            if found.secured {
                secured = true;
            }
        }
    }

    WifiStatus {
        radio_on: parsed.radio_on,
        connected: parsed.connected,
        ssid: parsed.ssid,
        signal: parsed.signal,
        secured,
        auth,
        networks,
    }
}

#[cfg(not(windows))]
pub fn get_wifi_status() -> WifiStatus {
    WifiStatus::default()
}

#[cfg(windows)]
pub fn connect_wifi(ssid: &str, password: Option<&str>, hidden: bool) -> Result<String, String> {
    let clean_ssid = ssid.trim();
    if clean_ssid.is_empty() {
        return Err("SSID cannot be empty".to_string());
    }

    let pass = password.unwrap_or("");
    let should_write_profile = !pass.is_empty() || hidden;

    if should_write_profile {
        let xml = build_wlan_profile_xml(clean_ssid, pass, hidden);
        let temp_path = std::env::temp_dir().join("yangitu-wlan-profile.xml");
        std::fs::write(&temp_path, xml.as_bytes())
            .map_err(|e| format!("failed to write WLAN profile: {e}"))?;
        let temp_arg = format!("filename={}", temp_path.to_string_lossy());
        let add_res = run_netsh(&["wlan", "add", "profile", &temp_arg, "user=current"]);
        // Delete temporary profile immediately so credentials never linger on disk
        let _ = std::fs::remove_file(&temp_path);
        add_res?;
    }

    let name_arg = format!("name={clean_ssid}");
    let ssid_arg = format!("ssid={clean_ssid}");
    run_netsh(&["wlan", "connect", &name_arg, &ssid_arg])
        .or_else(|_| run_netsh(&["wlan", "connect", &name_arg]))
}

#[cfg(not(windows))]
pub fn connect_wifi(_ssid: &str, _password: Option<&str>, _hidden: bool) -> Result<String, String> {
    Err("Wi-Fi control is Windows-only".to_string())
}

#[cfg(windows)]
pub fn disconnect_wifi() -> Result<String, String> {
    run_netsh(&["wlan", "disconnect"])
}

#[cfg(not(windows))]
pub fn disconnect_wifi() -> Result<String, String> {
    Err("Wi-Fi control is Windows-only".to_string())
}

#[cfg(windows)]
pub fn set_wifi_radio(enabled: bool) -> Result<(), String> {
    let state_word = if enabled { "On" } else { "Off" };
    let script = format!(
        r#"
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {{ $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' }})[0]
Function Await($WinRtTask, $ResultType) {{
    $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
    $netTask = $asTask.Invoke($null, @($WinRtTask))
    $netTask.Wait(-1) | Out-Null
    $netTask.Result
}}
[Windows.Devices.Radios.Radio,Windows.System.Devices,ContentType=WindowsRuntime] | Out-Null
[Windows.Devices.Radios.RadioAccessStatus,Windows.System.Devices,ContentType=WindowsRuntime] | Out-Null
[Windows.Devices.Radios.RadioState,Windows.System.Devices,ContentType=WindowsRuntime] | Out-Null
$access = Await ([Windows.Devices.Radios.Radio]::RequestAccessAsync()) ([Windows.Devices.Radios.RadioAccessStatus])
$radios = Await ([Windows.Devices.Radios.Radio]::GetRadiosAsync()) ([System.Collections.Generic.IReadOnlyList[Windows.Devices.Radios.Radio]])
$wifi = $radios | Where-Object {{ $_.Kind -eq 'WiFi' }}
if (-not $wifi) {{ throw 'No Wi-Fi radio found' }}
foreach ($r in $wifi) {{
    Await ($r.SetStateAsync([Windows.Devices.Radios.RadioState]::{state_word})) ([Windows.Devices.Radios.RadioAccessStatus]) | Out-Null
}}
"#
    );

    let out = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", &script])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("failed to toggle Wi-Fi radio: {e}"))?;

    if out.status.success() {
        Ok(())
    } else {
        let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
        Err(if stderr.is_empty() {
            "Failed to toggle Wi-Fi radio".to_string()
        } else {
            stderr
        })
    }
}

#[cfg(not(windows))]
pub fn set_wifi_radio(_enabled: bool) -> Result<(), String> {
    Err("Wi-Fi radio toggle is Windows-only".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_windows11_netsh_interfaces() {
        let sample = r#"
There is 1 interface on the system:

    Name                   : WiFi
    Description            : Intel(R) Wi-Fi 6 AX201 160MHz
    GUID                   : 12345678-1234-1234-1234-1234567890ab
    Physical address       : aa:bb:cc:dd:ee:ff
    State                  : connected
    SSID                   : NEW SALSA
    BSSID                  : 11:22:33:44:55:66
    Network type           : Infrastructure
    Radio type             : 802.11ax
    Authentication         : WPA2-Personal
    Cipher                 : CCMP
    Signal                 : 89%
"#;
        let parsed = parse_netsh_interfaces(sample);
        assert!(parsed.radio_on);
        assert!(parsed.connected);
        assert_eq!(parsed.ssid, "NEW SALSA");
        assert_eq!(parsed.signal, 89);
        assert!(parsed.secured);
        assert_eq!(parsed.auth, "WPA2-Personal");
    }

    #[test]
    fn parses_windows11_netsh_networks_and_dedups() {
        let sample = r#"
Interface name : WiFi
There are 3 networks currently visible.

SSID 1 : NEW SALSA
    Network type            : Infrastructure
    Authentication          : WPA2-Personal
    Encryption              : CCMP
    BSSID 1                 : 11:22:33:44:55:66
         Signal             : 82%

SSID 2 : Cafe Free
    Network type            : Infrastructure
    Authentication          : Open
    Encryption              : None
    BSSID 1                 : 22:33:44:55:66:77
         Signal             : 45%

SSID 3 : Office-5G
    Network type            : Infrastructure
    Authentication          : WPA3-Personal
    Encryption              : CCMP
    BSSID 1                 : 33:44:55:66:77:88
         Signal             : 94%
"#;
        let nets = parse_netsh_networks(sample, "NEW SALSA");
        assert_eq!(nets.len(), 3);
        // Connected network comes first
        assert_eq!(nets[0].ssid, "NEW SALSA");
        assert!(nets[0].connected);
        assert!(nets[0].secured);
        // Next strongest signal
        assert_eq!(nets[1].ssid, "Office-5G");
        assert!(nets[1].secured);
        assert_eq!(nets[1].signal, 94);
        // Open network
        assert_eq!(nets[2].ssid, "Cafe Free");
        assert!(!nets[2].secured);
    }

    #[test]
    fn builds_escaped_wlan_profile_xml() {
        let xml = build_wlan_profile_xml("My <WiFi> & \"Net\"", "p@ss<word>&1", true);
        assert!(xml.contains("My &lt;WiFi&gt; &amp; &quot;Net&quot;"));
        assert!(xml.contains("p@ss&lt;word&gt;&amp;1"));
        assert!(xml.contains("<nonBroadcast>true</nonBroadcast>"));
        assert!(xml.contains("<authentication>WPA2PSK</authentication>"));
    }

    #[test]
    fn dedups_and_sorts_wlan_networks() {
        let raw = vec![
            WifiNetworkItem {
                ssid: "JANGAN PAKE".into(),
                signal: 48,
                secured: true,
                connected: false,
                auth: "WPA2-Personal".into(),
            },
            WifiNetworkItem {
                ssid: "NEW SALSA".into(),
                signal: 72,
                secured: true,
                connected: false,
                auth: "WPA2-Personal".into(),
            },
            WifiNetworkItem {
                ssid: "NEW SALSA".into(),
                signal: 88,
                secured: true,
                connected: true,
                auth: "WPA2-Personal".into(),
            },
            WifiNetworkItem {
                ssid: "AndroidAP6D58".into(),
                signal: 22,
                secured: true,
                connected: false,
                auth: "WPA2-Personal".into(),
            },
            WifiNetworkItem {
                ssid: "   ".into(),
                signal: 99,
                secured: false,
                connected: false,
                auth: "Open".into(),
            },
        ];
        let res = dedup_and_sort_networks(raw, "NEW SALSA");
        assert_eq!(res.len(), 3);
        assert_eq!(res[0].ssid, "NEW SALSA");
        assert!(res[0].connected);
        assert_eq!(res[0].signal, 88);
        assert_eq!(res[1].ssid, "JANGAN PAKE");
        assert_eq!(res[2].ssid, "AndroidAP6D58");
    }
}
