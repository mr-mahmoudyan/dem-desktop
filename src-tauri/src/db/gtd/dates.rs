//! Calendar dates as "YYYY-MM-DD" strings (local dates chosen by the user).

fn days_in_month(y: i32, m: u32) -> u32 {
    match m {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        _ => {
            if (y % 4 == 0 && y % 100 != 0) || y % 400 == 0 {
                29
            } else {
                28
            }
        }
    }
}

pub fn parse(s: &str) -> Option<(i32, u32, u32)> {
    let b = s.as_bytes();
    if b.len() != 10 || b[4] != b'-' || b[7] != b'-' {
        return None;
    }
    if !s
        .char_indices()
        .all(|(i, c)| i == 4 || i == 7 || c.is_ascii_digit())
    {
        return None;
    }
    let (y, m, d): (i32, u32, u32) = (
        s[0..4].parse().ok()?,
        s[5..7].parse().ok()?,
        s[8..10].parse().ok()?,
    );
    ((1..=12).contains(&m) && d >= 1 && d <= days_in_month(y, m) && y >= 1970).then_some((y, m, d))
}

pub fn is_valid(s: &str) -> bool {
    parse(s).is_some()
}

// Howard Hinnant's civil-date algorithms.
fn days_from_civil(y: i32, m: u32, d: u32) -> i64 {
    let y = i64::from(if m <= 2 { y - 1 } else { y });
    let era = y.div_euclid(400);
    let yoe = y - era * 400;
    let mp = (i64::from(m) + 9) % 12;
    let doy = (153 * mp + 2) / 5 + i64::from(d) - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

fn civil_from_days(z: i64) -> (i32, u32, u32) {
    let z = z + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    let y = (yoe + era * 400) as i32 + i32::from(m <= 2);
    (y, m, d)
}

pub fn add_days(s: &str, n: i64) -> Option<String> {
    let (y, m, d) = parse(s)?;
    let (y, m, d) = civil_from_days(days_from_civil(y, m, d) + n);
    Some(format!("{y:04}-{m:02}-{d:02}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates() {
        for ok in ["2026-12-06", "2028-02-29", "1970-01-01"] {
            assert!(is_valid(ok), "{ok}");
        }
        for no in [
            "2026-02-29",
            "2026-13-01",
            "2026-00-10",
            "26-12-06",
            "2026/12/06",
            "",
            "1969-12-31",
            "2026-1-06",
            "+026-12-06",
        ] {
            assert!(!is_valid(no), "{no}");
        }
    }

    #[test]
    fn adds_days_across_boundaries() {
        assert_eq!(add_days("2026-12-06", 1).as_deref(), Some("2026-12-07"));
        assert_eq!(add_days("2026-12-31", 1).as_deref(), Some("2027-01-01"));
        assert_eq!(add_days("2028-02-28", 1).as_deref(), Some("2028-02-29"));
        assert_eq!(add_days("2026-02-28", 1).as_deref(), Some("2026-03-01"));
        assert_eq!(add_days("2026-03-01", -1).as_deref(), Some("2026-02-28"));
        assert_eq!(add_days("2026-12-06", 365).as_deref(), Some("2027-12-06"));
        assert_eq!(add_days("2026-12-06", 0).as_deref(), Some("2026-12-06"));
        assert_eq!(add_days("nope", 1), None);
    }

    #[test]
    fn round_trips_many_days() {
        let mut d = "1970-01-01".to_string();
        for _ in 0..30_000 {
            let next = add_days(&d, 1).unwrap();
            assert!(next > d, "{d} -> {next}");
            assert!(is_valid(&next));
            assert_eq!(add_days(&next, -1).unwrap(), d);
            d = next;
        }
    }
}
