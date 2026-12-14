//! Pure logic for freezing / recovering / firing a running focus session.

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RunningSession {
    pub id: String,
    /// Unix ms UTC when the session ends.
    pub end_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Freeze {
    Paused { remaining_ms: i64 },
    AlreadyEnded,
}

pub fn freeze_at(s: &RunningSession, at: i64) -> Freeze {
    let remaining = s.end_at - at;
    if remaining <= 0 {
        Freeze::AlreadyEnded
    } else {
        Freeze::Paused {
            remaining_ms: remaining,
        }
    }
}

pub fn on_quit(s: &RunningSession, now: i64) -> Freeze {
    freeze_at(s, now)
}

/// After crash / kill -9: freeze at the last heartbeat, so downtime isn't counted.
pub fn on_startup_recover(s: &RunningSession, last_heartbeat: Option<i64>, now: i64) -> Freeze {
    let at = last_heartbeat.map(|h| h.min(now)).unwrap_or(now);
    freeze_at(s, at)
}

#[derive(Default)]
pub struct Announcer {
    last: Option<(String, i64)>,
}

impl Announcer {
    pub fn mark(&mut self, s: &RunningSession) {
        self.last = Some((s.id.clone(), s.end_at));
    }

    /// True exactly once per (id, end_at) when now >= end_at.
    pub fn should_fire(&mut self, s: &RunningSession, now: i64) -> bool {
        if now < s.end_at {
            return false;
        }
        let key = (s.id.clone(), s.end_at);
        if self.last.as_ref() == Some(&key) {
            return false;
        }
        self.last = Some(key);
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn s(end_at: i64) -> RunningSession {
        RunningSession {
            id: "a".into(),
            end_at,
        }
    }

    #[test]
    fn quit_freezes_remaining() {
        assert_eq!(
            on_quit(&s(10_000), 4_000),
            Freeze::Paused {
                remaining_ms: 6_000
            }
        );
    }
    #[test]
    fn quit_after_end_is_already_ended() {
        assert_eq!(on_quit(&s(10_000), 10_000), Freeze::AlreadyEnded);
        assert_eq!(on_quit(&s(10_000), 12_000), Freeze::AlreadyEnded);
    }
    #[test]
    fn recover_uses_heartbeat_not_now() {
        let two_days = 2 * 24 * 3600 * 1000;
        assert_eq!(
            on_startup_recover(&s(10_000), Some(4_000), 4_000 + two_days),
            Freeze::Paused {
                remaining_ms: 6_000
            }
        );
    }
    #[test]
    fn recover_without_heartbeat_uses_now() {
        assert_eq!(
            on_startup_recover(&s(10_000), None, 3_000),
            Freeze::Paused {
                remaining_ms: 7_000
            }
        );
    }
    #[test]
    fn recover_ignores_heartbeat_in_future() {
        assert_eq!(
            on_startup_recover(&s(10_000), Some(9_000), 3_000),
            Freeze::Paused {
                remaining_ms: 7_000
            }
        );
    }
    #[test]
    fn announcer_fires_once() {
        let mut a = Announcer::default();
        let x = s(10_000);
        assert!(!a.should_fire(&x, 9_999));
        assert!(a.should_fire(&x, 10_000));
        assert!(!a.should_fire(&x, 10_500));
    }
    #[test]
    fn marked_end_does_not_fire() {
        let mut a = Announcer::default();
        a.mark(&s(10_000));
        assert!(!a.should_fire(&s(10_000), 99_999));
    }
    #[test]
    fn announcer_fires_again_for_new_end() {
        let mut a = Announcer::default();
        assert!(a.should_fire(&s(10_000), 10_000));
        assert!(a.should_fire(&s(20_000), 20_000));
    }
}
