use rusqlite::Connection;

use crate::error::AppError;

/// Append-only. Never edit a migration that has shipped; add a new one.
const MIGRATIONS: &[&str] = &[
    include_str!("../../migrations/0001_init.sql"),
    include_str!("../../migrations/0002_sessions.sql"),
    include_str!("../../migrations/0003_inbox_item.sql"),
    include_str!("../../migrations/0004_organize.sql"),
    include_str!("../../migrations/0005_habits.sql"),
    include_str!("../../migrations/0006_monthly_habits.sql"),
];

pub fn run(conn: &mut Connection) -> Result<(), AppError> {
    let current: i64 = conn.query_row("PRAGMA user_version", [], |r| r.get(0))?;

    if current < 0 || current as usize > MIGRATIONS.len() {
        return Err(AppError::Invalid(
            "this database was created by a newer version of DEM".into(),
        ));
    }

    for (index, sql) in MIGRATIONS.iter().enumerate().skip(current as usize) {
        let tx = conn.transaction()?;
        tx.execute_batch(sql)?;
        tx.execute_batch(&format!("PRAGMA user_version = {}", index + 1))?;
        tx.commit()?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn applies_all_migrations_once() {
        let mut conn = Connection::open_in_memory().unwrap();
        run(&mut conn).unwrap();
        run(&mut conn).unwrap(); // idempotent

        let version: i64 = conn
            .query_row("PRAGMA user_version", [], |r| r.get(0))
            .unwrap();
        assert_eq!(version, MIGRATIONS.len() as i64);
    }

    #[test]
    fn monthly_repeat_migration_keeps_existing_habits_weekly() {
        let mut conn = Connection::open_in_memory().unwrap();
        for (index, sql) in MIGRATIONS.iter().take(5).enumerate() {
            conn.execute_batch(sql).unwrap();
            conn.execute_batch(&format!("PRAGMA user_version = {}", index + 1))
                .unwrap();
        }
        conn.execute(
            "INSERT INTO habit (id, title, created_at, updated_at) VALUES ('old', 'Old habit', 1, 1)",
            [],
        )
        .unwrap();

        run(&mut conn).unwrap();

        let (frequency, month_day): (String, Option<i64>) = conn
            .query_row(
                "SELECT frequency, month_day FROM habit WHERE id = 'old'",
                [],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .unwrap();
        assert_eq!((frequency.as_str(), month_day), ("weekly", None));
    }

    #[test]
    fn refuses_a_database_from_a_newer_app() {
        let mut conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("PRAGMA user_version = 999").unwrap();
        assert!(matches!(run(&mut conn), Err(AppError::Invalid(_))));
    }
}
