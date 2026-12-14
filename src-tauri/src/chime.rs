use rodio::{OutputStream, Sink, Source, source::SineWave};
use std::time::Duration;

/// Two-note chime. Blocking: call from a thread.
pub fn play_chime() -> Result<(), String> {
    let (_stream, handle) = OutputStream::try_default().map_err(|e| e.to_string())?;
    let sink = Sink::try_new(&handle).map_err(|e| e.to_string())?;
    let note = |hz: f32, ms: u64| {
        SineWave::new(hz)
            .take_duration(Duration::from_millis(ms))
            .fade_in(Duration::from_millis(15))
            .amplify(0.25)
    };
    sink.append(note(880.0, 180));
    sink.append(note(1318.5, 420));
    sink.sleep_until_end();
    Ok(())
}
