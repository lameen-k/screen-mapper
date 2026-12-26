use crate::error::{Error, Result};

/// Few enough that the largest screenshots allowed still fit in memory together.
const THREADS: usize = 4;

/// Shares slow work, such as making thumbnails, between a few threads. Each gets a part of the items.
pub(crate) fn share<T: Send, R: Send>(
    mut items: Vec<T>,
    work: impl Fn(Vec<T>) -> Result<Vec<R>> + Sync,
) -> Result<Vec<R>> {
    let threads = std::thread::available_parallelism().map_or(1, |n| n.get().min(THREADS));
    let size = items.len().div_ceil(threads).max(1);
    let mut parts = vec![];
    while !items.is_empty() {
        parts.push(items.split_off(items.len().saturating_sub(size)));
    }
    let work = &work;
    std::thread::scope(|scope| {
        let running: Vec<_> = parts.into_iter().map(|part| scope.spawn(move || work(part))).collect();
        let mut done = vec![];
        for thread in running {
            done.extend(thread.join().map_err(|_| Error::Io(std::io::Error::other("The work was interrupted")))??);
        }
        Ok(done)
    })
}
