//! Pure rules for the mini timer popover and for navigation requests from other windows.
//! No Tauri imports, so they are unit tested.

/// The visible card, from the design.
const CARD_WIDTH: f64 = 336.0;
const CARD_HEIGHT: f64 = 370.0;
/// Transparent room around the card to keep its rounded corners clear of the window edge.
const PAD: f64 = 15.0;
const PAD_TOP: f64 = 12.0;
const PAD_BOTTOM: f64 = 14.0;
/// The window is the card plus its transparent room.
pub const WINDOW_WIDTH: f64 = CARD_WIDTH + 2.0 * PAD;
pub const WINDOW_HEIGHT: f64 = CARD_HEIGHT + PAD_TOP + PAD_BOTTOM;
/// Gap between the card and the screen edge.
const MARGIN: f64 = 12.0;
/// The GNOME top bar is about 32 px high; leave a little air below it.
const TOP_BAR: f64 = 40.0;
/// Where the window goes so that the card sits in the top-right corner of the monitor, just
/// below the top bar. All values are logical pixels.
pub fn corner(monitor_x: f64, monitor_y: f64, monitor_width: f64) -> (f64, f64) {
    let x = monitor_x + monitor_width - MARGIN - CARD_WIDTH - PAD;
    (x.max(monitor_x), monitor_y + TOP_BAR - PAD_TOP)
}

/// Paths other windows may ask the main window to open: absolute, inside the app, no query tricks.
pub fn valid_app_path(path: &str) -> bool {
    path.starts_with('/')
        && !path.starts_with("//")
        && path.len() <= 200
        && !path.contains("://")
        && !path.contains('\\')
        && !path.chars().any(|c| c.is_control())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_card_sits_in_the_top_right_corner_below_the_top_bar() {
        let (x, y) = corner(0.0, 0.0, 1920.0);
        // The card is the window minus the transparent room on its left and top.
        assert_eq!(x + PAD + CARD_WIDTH, 1920.0 - 12.0);
        assert_eq!(y + PAD_TOP, 40.0);
        // A second monitor to the right starts at x = 1920.
        let (x2, _) = corner(1920.0, 0.0, 1280.0);
        assert_eq!(x2 + PAD + CARD_WIDTH, 1920.0 + 1280.0 - 12.0);
    }

    #[test]
    fn the_window_is_the_card_plus_transparent_room() {
        assert_eq!((WINDOW_WIDTH, WINDOW_HEIGHT), (366.0, 396.0));
    }

    #[test]
    fn a_monitor_narrower_than_the_window_never_pushes_it_off_the_left_edge() {
        assert_eq!(corner(0.0, 0.0, 200.0).0, 0.0);
    }

    #[test]
    fn only_paths_inside_the_app_are_accepted() {
        for ok in ["/inbox", "/review", "/projects/abc?status=done", "/"] {
            assert!(valid_app_path(ok), "{ok}");
        }
        for bad in [
            "",
            "inbox",
            "//evil.com",
            "https://evil.com",
            "/a://b",
            "/a\\b",
            "/a\nb",
            &format!("/{}", "x".repeat(300)),
        ] {
            assert!(!valid_app_path(bad), "{bad:?}");
        }
    }
}
