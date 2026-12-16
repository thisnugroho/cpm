//! Release notes. `CHANGELOG.md` is built into the app, so What's New works without a network request.

use semver::Version;
use serde::Serialize;
use tauri::{AppHandle, Manager};

use crate::commands::AppState;
use crate::db::settings;
use crate::error::AppError;

const CHANGELOG: &str = include_str!("../../CHANGELOG.md");
/// Versions before this one did not record what the user had seen.
const BEFORE_CHANGELOG: &str = "0.1.0";

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Release {
    pub version: String,
    pub date: String,
    /// `###` headings and `-` items.
    pub notes: String,
}

fn parse(changelog: &str) -> Vec<Release> {
    // The text before the first heading is the introduction.
    changelog
        .split("\n## ")
        .skip(1)
        .filter_map(|section| {
            let (heading, notes) = section.split_once('\n')?;
            let (version, date) = heading.split_once(" - ")?;
            Some(Release {
                version: version.trim().into(),
                date: date.trim().into(),
                notes: notes.trim().into(),
            })
        })
        .collect()
}

/// Releases after `seen`, up to and including `current`.
fn between(releases: Vec<Release>, seen: &str, current: &Version) -> Vec<Release> {
    let Ok(seen) = Version::parse(seen) else {
        return Vec::new();
    };
    releases
        .into_iter()
        .filter(|r| Version::parse(&r.version).is_ok_and(|v| v > seen && v <= *current))
        .collect()
}

/// `had_data` tells an update from a version without this record apart from a first launch,
/// which has nothing to compare with and shows no notes.
pub fn init(app: &AppHandle, had_data: bool) -> Result<(), AppError> {
    let state = app.state::<AppState>();
    let conn = state.db.conn();
    if settings::get(&conn, settings::SEEN_VERSION)?.is_none() {
        let current = app.package_info().version.to_string();
        let seen = if had_data { BEFORE_CHANGELOG } else { &current };
        settings::set(&conn, settings::SEEN_VERSION, seen)?;
    }
    Ok(())
}

/// Notes the user has not closed yet, newest first.
pub fn unseen(app: &AppHandle) -> Result<Vec<Release>, AppError> {
    let seen = settings::get(&app.state::<AppState>().db.conn(), settings::SEEN_VERSION)?;
    Ok(seen.map_or_else(Vec::new, |seen| {
        between(parse(CHANGELOG), &seen, &app.package_info().version)
    }))
}

pub fn mark_seen(app: &AppHandle) -> Result<(), AppError> {
    settings::set(
        &app.state::<AppState>().db.conn(),
        settings::SEEN_VERSION,
        &app.package_info().version.to_string(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn versions(seen: &str, current: &str) -> Vec<String> {
        let log = "# Log\nintro\n\n## 0.10.0 - d3\n\n- c\n\n## 0.9.0 - d2\n\n### New\n- b\n\n## 0.1.0 - d1\n\n- a\n";
        between(parse(log), seen, &Version::parse(current).unwrap())
            .into_iter()
            .map(|r| r.version)
            .collect()
    }

    #[test]
    fn lists_every_version_since_the_last_one_seen() {
        assert_eq!(versions("0.1.0", "0.10.0"), ["0.10.0", "0.9.0"]);
        assert_eq!(versions("0.1.0", "0.9.0"), ["0.9.0"]);
        assert!(versions("0.10.0", "0.10.0").is_empty());
        assert!(versions("0.10.0", "0.9.0").is_empty());
    }

    #[test]
    fn this_version_has_notes_in_the_changelog() {
        let current = env!("CARGO_PKG_VERSION");
        let release = parse(CHANGELOG)
            .into_iter()
            .find(|r| r.version == current)
            .expect("add this version to CHANGELOG.md");
        assert!(!release.notes.is_empty());
    }
}
