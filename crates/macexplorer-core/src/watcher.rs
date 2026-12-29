use crate::fs_ops::resolve_input_path;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::Path;
use std::sync::{Arc, Mutex};

const MAX_WATCHED_DIRS: usize = 16;

fn normalize_dir_str(s: &str) -> String {
    if s.len() > 1 {
        s.trim_end_matches('/').to_string()
    } else {
        s.to_string()
    }
}

/// Maps both canonical and lexical directory paths to the caller-requested directory strings.
/// This ensures macOS symlinks/firmlinks (e.g. `/tmp` -> `/private/tmp`) always match open tabs.
fn build_watch_map(raw_paths: &[String]) -> (Vec<String>, HashMap<String, Vec<String>>) {
    let mut canonical_list: Vec<String> = Vec::new();
    let mut dir_map: HashMap<String, Vec<String>> = HashMap::new();
    let mut seen_requested: HashSet<String> = HashSet::new();

    for raw in raw_paths {
        let trimmed = raw.trim();
        if trimmed.is_empty() || trimmed.starts_with("explorer://") {
            continue;
        }
        let resolved = resolve_input_path(trimmed);
        if !resolved.is_dir() {
            continue;
        }
        let req_norm = normalize_dir_str(&resolved.to_string_lossy());
        if !seen_requested.insert(req_norm.clone()) {
            continue;
        }

        let canon_norm = fs::canonicalize(&resolved)
            .map(|p| normalize_dir_str(&p.to_string_lossy()))
            .unwrap_or_else(|_| req_norm.clone());

        if !canonical_list.contains(&canon_norm) {
            if canonical_list.len() >= MAX_WATCHED_DIRS {
                break;
            }
            canonical_list.push(canon_norm.clone());
        }

        let entry_canon = dir_map.entry(canon_norm).or_default();
        if !entry_canon.contains(&req_norm) {
            entry_canon.push(req_norm.clone());
        }

        let entry_lex = dir_map.entry(req_norm.clone()).or_default();
        if !entry_lex.contains(&req_norm) {
            entry_lex.push(req_norm);
        }
    }

    (canonical_list, dir_map)
}

/// Matches a raw filesystem event path (either the watched directory itself or an immediate child)
/// back to the watched tab directory paths, ignoring noisy deep subdirectory churn.
#[cfg(target_os = "macos")]
fn match_direct_watched_dirs(
    event_path: &str,
    dir_map: &HashMap<String, Vec<String>>,
    out: &mut Vec<String>,
) {
    let norm = normalize_dir_str(event_path);
    if norm == "/" {
        // Root or kernel-dropped coalesced notification: notify all watched directories
        for targets in dir_map.values() {
            for t in targets {
                if !out.contains(t) {
                    out.push(t.clone());
                }
            }
        }
        return;
    }

    if let Some(targets) = dir_map.get(&norm) {
        for t in targets {
            if !out.contains(t) {
                out.push(t.clone());
            }
        }
    }

    if let Some(parent) = Path::new(&norm).parent() {
        let parent_str = normalize_dir_str(&parent.to_string_lossy());
        if let Some(targets) = dir_map.get(&parent_str) {
            for t in targets {
                if !out.contains(t) {
                    out.push(t.clone());
                }
            }
        }
    }
}

// ============================================================================
// macOS Implementation: Native CoreServices FSEventStream on Serial GCD Queue
// (0% idle CPU, kernel-coalesced 200ms latency, non-blocking volume unmount)
// ============================================================================
#[cfg(target_os = "macos")]
mod platform {
    use super::*;
    use std::ffi::{c_char, c_void, CStr};
    use std::ptr;
    use std::sync::atomic::{AtomicBool, Ordering};

    type CFAllocatorRef = *const c_void;
    type CFArrayRef = *const c_void;
    type CFStringRef = *const c_void;
    type CFTypeRef = *const c_void;
    type CFIndex = isize;
    type CFStringEncoding = u32;
    type CFTimeInterval = f64;
    type FSEventStreamRef = *mut c_void;
    type ConstFSEventStreamRef = *const c_void;
    type FSEventStreamEventId = u64;
    type FSEventStreamCreateFlags = u32;
    type FSEventStreamEventFlags = u32;
    type DispatchQueueT = *mut c_void;

    const K_CF_STRING_ENCODING_UTF8: CFStringEncoding = 0x0800_0100;
    const K_FS_EVENT_STREAM_EVENT_ID_SINCE_NOW: FSEventStreamEventId = 0xFFFF_FFFF_FFFF_FFFF;
    const K_FS_EVENT_STREAM_CREATE_FLAG_FILE_EVENTS: FSEventStreamCreateFlags = 0x0000_0010;

    #[repr(C)]
    struct FSEventStreamContext {
        version: CFIndex,
        info: *mut c_void,
        retain: Option<unsafe extern "C" fn(*const c_void) -> *const c_void>,
        release: Option<unsafe extern "C" fn(*const c_void)>,
        copy_description: Option<unsafe extern "C" fn(*const c_void) -> CFStringRef>,
    }

    type FSEventStreamCallback = unsafe extern "C" fn(
        stream_ref: ConstFSEventStreamRef,
        client_callback_info: *mut c_void,
        num_events: usize,
        event_paths: *mut c_void,
        event_flags: *const FSEventStreamEventFlags,
        event_ids: *const FSEventStreamEventId,
    );

    #[link(name = "CoreFoundation", kind = "framework")]
    extern "C" {
        static kCFTypeArrayCallBacks: c_void;

        fn CFStringCreateWithBytes(
            alloc: CFAllocatorRef,
            bytes: *const u8,
            num_bytes: CFIndex,
            encoding: CFStringEncoding,
            is_external_representation: u8,
        ) -> CFStringRef;
        fn CFArrayCreate(
            allocator: CFAllocatorRef,
            values: *const *const c_void,
            num_values: CFIndex,
            callbacks: *const c_void,
        ) -> CFArrayRef;
        fn CFRelease(cf: CFTypeRef);
    }

    #[link(name = "CoreServices", kind = "framework")]
    extern "C" {
        fn FSEventStreamCreate(
            allocator: CFAllocatorRef,
            callback: FSEventStreamCallback,
            context: *mut FSEventStreamContext,
            paths_to_watch: CFArrayRef,
            since_when: FSEventStreamEventId,
            latency: CFTimeInterval,
            flags: FSEventStreamCreateFlags,
        ) -> FSEventStreamRef;
        fn FSEventStreamSetDispatchQueue(stream_ref: FSEventStreamRef, queue: DispatchQueueT);
        fn FSEventStreamStart(stream_ref: FSEventStreamRef) -> u8;
        fn FSEventStreamStop(stream_ref: FSEventStreamRef);
        fn FSEventStreamInvalidate(stream_ref: FSEventStreamRef);
        fn FSEventStreamRelease(stream_ref: FSEventStreamRef);
    }

    extern "C" {
        fn dispatch_queue_create(label: *const c_char, attr: *const c_void) -> DispatchQueueT;
        fn dispatch_release(object: DispatchQueueT);
    }

    struct StreamCallbackState {
        active: AtomicBool,
        dir_map: HashMap<String, Vec<String>>,
        callback: Arc<dyn Fn(Vec<String>) + Send + Sync>,
    }

    unsafe extern "C" fn release_stream_context(info: *const c_void) {
        if !info.is_null() {
            drop(Arc::from_raw(info as *const StreamCallbackState));
        }
    }

    unsafe extern "C" fn fsevent_callback(
        _stream_ref: ConstFSEventStreamRef,
        client_callback_info: *mut c_void,
        num_events: usize,
        event_paths: *mut c_void,
        _event_flags: *const FSEventStreamEventFlags,
        _event_ids: *const FSEventStreamEventId,
    ) {
        if client_callback_info.is_null() || event_paths.is_null() || num_events == 0 {
            return;
        }
        let state = &*(client_callback_info as *const StreamCallbackState);
        if !state.active.load(Ordering::Acquire) {
            return;
        }

        let raw_c_paths = event_paths as *const *const c_char;
        let mut matched: Vec<String> = Vec::new();
        for i in 0..num_events {
            let c_ptr = *raw_c_paths.add(i);
            if c_ptr.is_null() {
                continue;
            }
            let ev_str = CStr::from_ptr(c_ptr).to_string_lossy();
            match_direct_watched_dirs(&ev_str, &state.dir_map, &mut matched);
        }

        if !matched.is_empty() && state.active.load(Ordering::Acquire) {
            (state.callback)(matched);
        }
    }

    pub struct PlatformWatcher {
        callback: Arc<dyn Fn(Vec<String>) + Send + Sync>,
        queue: DispatchQueueT,
        stream: FSEventStreamRef,
        current_state: Option<Arc<StreamCallbackState>>,
        current_canonical: Vec<String>,
    }

    // FSEventStream and serial GCD queue pointers are thread-safe when guarded by DirectoryWatcher's Mutex.
    unsafe impl Send for PlatformWatcher {}

    impl PlatformWatcher {
        pub fn new(callback: Arc<dyn Fn(Vec<String>) + Send + Sync>) -> Self {
            let queue =
                unsafe { dispatch_queue_create(c"com.macexplorer.dirwatcher".as_ptr(), ptr::null()) };
            Self {
                callback,
                queue,
                stream: ptr::null_mut(),
                current_state: None,
                current_canonical: Vec::new(),
            }
        }

        fn stop_current_stream(&mut self) {
            if let Some(st) = self.current_state.take() {
                st.active.store(false, Ordering::Release);
            }
            if !self.stream.is_null() {
                unsafe {
                    FSEventStreamStop(self.stream);
                    FSEventStreamInvalidate(self.stream);
                    FSEventStreamRelease(self.stream);
                }
                self.stream = ptr::null_mut();
            }
            self.current_canonical.clear();
        }

        pub fn set_directories(&mut self, raw_paths: &[String]) {
            let (canonical_list, dir_map) = build_watch_map(raw_paths);
            if canonical_list == self.current_canonical {
                // Update lexical mapping if needed when canonical set is identical
                if !canonical_list.is_empty() {
                    if let Some(curr) = &self.current_state {
                        if curr.dir_map == dir_map {
                            return;
                        }
                    }
                } else {
                    return;
                }
            }

            self.stop_current_stream();
            if canonical_list.is_empty() || self.queue.is_null() {
                return;
            }

            unsafe {
                let mut cf_strings: Vec<CFStringRef> = Vec::with_capacity(canonical_list.len());
                for p in &canonical_list {
                    let s = CFStringCreateWithBytes(
                        ptr::null(),
                        p.as_ptr(),
                        p.len() as CFIndex,
                        K_CF_STRING_ENCODING_UTF8,
                        0,
                    );
                    if !s.is_null() {
                        cf_strings.push(s);
                    }
                }

                if cf_strings.is_empty() {
                    return;
                }

                let cf_array = CFArrayCreate(
                    ptr::null(),
                    cf_strings.as_ptr() as *const *const c_void,
                    cf_strings.len() as CFIndex,
                    &kCFTypeArrayCallBacks as *const c_void,
                );

                for s in cf_strings {
                    CFRelease(s);
                }

                if cf_array.is_null() {
                    return;
                }

                let state = Arc::new(StreamCallbackState {
                    active: AtomicBool::new(true),
                    dir_map,
                    callback: Arc::clone(&self.callback),
                });
                let info_ptr = Arc::into_raw(Arc::clone(&state)) as *mut c_void;

                let mut ctx = FSEventStreamContext {
                    version: 0,
                    info: info_ptr,
                    retain: None,
                    release: Some(release_stream_context),
                    copy_description: None,
                };

                // 0.22s kernel latency coalesces burst writes with near-zero CPU usage
                let stream = FSEventStreamCreate(
                    ptr::null(),
                    fsevent_callback,
                    &mut ctx,
                    cf_array,
                    K_FS_EVENT_STREAM_EVENT_ID_SINCE_NOW,
                    0.22,
                    K_FS_EVENT_STREAM_CREATE_FLAG_FILE_EVENTS,
                );

                CFRelease(cf_array);

                if stream.is_null() {
                    // FSEventStreamCreate failed before taking ownership of context
                    drop(Arc::from_raw(info_ptr as *const StreamCallbackState));
                    return;
                }

                FSEventStreamSetDispatchQueue(stream, self.queue);
                if FSEventStreamStart(stream) == 0 {
                    FSEventStreamInvalidate(stream);
                    FSEventStreamRelease(stream);
                    return;
                }

                self.stream = stream;
                self.current_state = Some(state);
                self.current_canonical = canonical_list;
            }
        }
    }

    impl Drop for PlatformWatcher {
        fn drop(&mut self) {
            self.stop_current_stream();
            if !self.queue.is_null() {
                unsafe {
                    dispatch_release(self.queue);
                }
                self.queue = ptr::null_mut();
            }
        }
    }
}

// ============================================================================
// Linux Implementation: Kernel inotify + poll + 200ms Burst Coalescing
// (0% idle CPU, wakes on pipe command or kernel directory vnode event)
// ============================================================================
#[cfg(target_os = "linux")]
mod platform {
    use super::*;
    use std::ffi::CString;
    use std::os::unix::ffi::OsStrExt;
    use std::sync::mpsc::{self, Sender};
    use std::thread::{self, JoinHandle};
    use std::time::{Duration, Instant};

    enum WatcherCmd {
        Update(Vec<String>, HashMap<String, Vec<String>>),
        Shutdown,
    }

    pub struct PlatformWatcher {
        cmd_tx: Option<Sender<WatcherCmd>>,
        wake_write_fd: i32,
        worker: Option<JoinHandle<()>>,
        current_canonical: Vec<String>,
        current_map: HashMap<String, Vec<String>>,
    }

    impl PlatformWatcher {
        pub fn new(callback: Arc<dyn Fn(Vec<String>) + Send + Sync>) -> Self {
            let mut pipe_fds = [-1i32; 2];
            let pipe_ok = unsafe { libc::pipe2(pipe_fds.as_mut_ptr(), libc::O_NONBLOCK | libc::O_CLOEXEC) } == 0;
            if !pipe_ok {
                return Self {
                    cmd_tx: None,
                    wake_write_fd: -1,
                    worker: None,
                    current_canonical: Vec::new(),
                    current_map: HashMap::new(),
                };
            }

            let wake_read_fd = pipe_fds[0];
            let wake_write_fd = pipe_fds[1];
            let (tx, rx) = mpsc::channel::<WatcherCmd>();

            let handle = thread::Builder::new()
                .name("macexplorer-inotify".to_string())
                .spawn(move || {
                    run_inotify_loop(wake_read_fd, rx, callback);
                    unsafe {
                        libc::close(wake_read_fd);
                    }
                })
                .ok();

            Self {
                cmd_tx: Some(tx),
                wake_write_fd,
                worker: handle,
                current_canonical: Vec::new(),
                current_map: HashMap::new(),
            }
        }

        fn poke_wake_pipe(&self) {
            if self.wake_write_fd >= 0 {
                let byte = [1u8; 1];
                unsafe {
                    let _ = libc::write(self.wake_write_fd, byte.as_ptr() as *const libc::c_void, 1);
                }
            }
        }

        pub fn set_directories(&mut self, raw_paths: &[String]) {
            let (canonical_list, dir_map) = build_watch_map(raw_paths);
            if canonical_list == self.current_canonical && dir_map == self.current_map {
                return;
            }
            self.current_canonical = canonical_list.clone();
            self.current_map = dir_map.clone();
            if let Some(tx) = &self.cmd_tx {
                if tx.send(WatcherCmd::Update(canonical_list, dir_map)).is_ok() {
                    self.poke_wake_pipe();
                }
            }
        }
    }

    impl Drop for PlatformWatcher {
        fn drop(&mut self) {
            if let Some(tx) = self.cmd_tx.take() {
                let _ = tx.send(WatcherCmd::Shutdown);
                self.poke_wake_pipe();
            }
            if let Some(h) = self.worker.take() {
                let _ = h.join();
            }
            if self.wake_write_fd >= 0 {
                unsafe {
                    libc::close(self.wake_write_fd);
                }
                self.wake_write_fd = -1;
            }
        }
    }

    fn drain_pipe(fd: i32) {
        let mut buf = [0u8; 64];
        loop {
            let n = unsafe { libc::read(fd, buf.as_mut_ptr() as *mut libc::c_void, buf.len()) };
            if n <= 0 {
                break;
            }
        }
    }

    fn run_inotify_loop(
        wake_read_fd: i32,
        rx: mpsc::Receiver<WatcherCmd>,
        callback: Arc<dyn Fn(Vec<String>) + Send + Sync>,
    ) {
        let inotify_fd = unsafe { libc::inotify_init1(libc::IN_NONBLOCK | libc::IN_CLOEXEC) };
        if inotify_fd < 0 {
            return;
        }

        let watch_mask: u32 = libc::IN_CREATE
            | libc::IN_DELETE
            | libc::IN_MOVED_FROM
            | libc::IN_MOVED_TO
            | libc::IN_CLOSE_WRITE
            | libc::IN_MODIFY
            | libc::IN_ATTRIB
            | libc::IN_DELETE_SELF
            | libc::IN_MOVE_SELF;

        let mut wd_to_canon: HashMap<i32, String> = HashMap::new();
        let mut dir_map: HashMap<String, Vec<String>> = HashMap::new();
        let mut pending_dirs: Vec<String> = Vec::new();
        let mut flush_deadline: Option<Instant> = None;
        let debounce = Duration::from_millis(200);
        let mut event_buf = [0u8; 8192];

        loop {
            let timeout_ms: i32 = match flush_deadline {
                Some(dl) => {
                    let now = Instant::now();
                    if now >= dl {
                        0
                    } else {
                        dl.duration_since(now).as_millis().min(2000) as i32
                    }
                }
                None => -1, // 0% idle CPU: sleep indefinitely until kernel event or command!
            };

            let mut poll_fds = [
                libc::pollfd {
                    fd: wake_read_fd,
                    events: libc::POLLIN,
                    revents: 0,
                },
                libc::pollfd {
                    fd: inotify_fd,
                    events: libc::POLLIN,
                    revents: 0,
                },
            ];

            let rc = unsafe { libc::poll(poll_fds.as_mut_ptr(), 2, timeout_ms) };
            if rc < 0 {
                let err = std::io::Error::last_os_error();
                if err.kind() == std::io::ErrorKind::Interrupted {
                    continue;
                }
                break;
            }

            if (poll_fds[0].revents & libc::POLLIN) != 0 {
                drain_pipe(wake_read_fd);
                while let Ok(cmd) = rx.try_recv() {
                    match cmd {
                        WatcherCmd::Shutdown => {
                            for (&wd, _) in &wd_to_canon {
                                unsafe {
                                    libc::inotify_rm_watch(inotify_fd, wd);
                                }
                            }
                            unsafe {
                                libc::close(inotify_fd);
                            }
                            return;
                        }
                        WatcherCmd::Update(new_canons, new_map) => {
                            for (&wd, _) in &wd_to_canon {
                                unsafe {
                                    libc::inotify_rm_watch(inotify_fd, wd);
                                }
                            }
                            wd_to_canon.clear();
                            pending_dirs.clear();
                            flush_deadline = None;
                            dir_map = new_map;

                            for canon in new_canons {
                                if let Ok(c_path) =
                                    CString::new(Path::new(&canon).as_os_str().as_bytes())
                                {
                                    let wd = unsafe {
                                        libc::inotify_add_watch(
                                            inotify_fd,
                                            c_path.as_ptr(),
                                            watch_mask,
                                        )
                                    };
                                    if wd >= 0 {
                                        wd_to_canon.insert(wd, canon);
                                    }
                                }
                            }
                        }
                    }
                }
            }

            if (poll_fds[1].revents & libc::POLLIN) != 0 {
                loop {
                    let n = unsafe {
                        libc::read(
                            inotify_fd,
                            event_buf.as_mut_ptr() as *mut libc::c_void,
                            event_buf.len(),
                        )
                    };
                    if n <= 0 {
                        break;
                    }
                    let n_usize = n as usize;
                    let mut offset = 0usize;
                    let hdr_size = std::mem::size_of::<libc::inotify_event>();
                    while offset + hdr_size <= n_usize {
                        let ev = unsafe {
                            std::ptr::read_unaligned(
                                event_buf.as_ptr().add(offset) as *const libc::inotify_event
                            )
                        };
                        if let Some(canon) = wd_to_canon.get(&ev.wd) {
                            if let Some(targets) = dir_map.get(canon) {
                                for t in targets {
                                    if !pending_dirs.contains(t) {
                                        pending_dirs.push(t.clone());
                                    }
                                }
                            }
                        }
                        offset += hdr_size + (ev.len as usize);
                    }
                }

                if !pending_dirs.is_empty() && flush_deadline.is_none() {
                    flush_deadline = Some(Instant::now() + debounce);
                }
            }

            if let Some(dl) = flush_deadline {
                if Instant::now() >= dl {
                    flush_deadline = None;
                    if !pending_dirs.is_empty() {
                        let batch = std::mem::take(&mut pending_dirs);
                        (callback)(batch);
                    }
                }
            }
        }

        for (&wd, _) in &wd_to_canon {
            unsafe {
                libc::inotify_rm_watch(inotify_fd, wd);
            }
        }
        unsafe {
            libc::close(inotify_fd);
        }
    }
}

#[cfg(not(any(target_os = "macos", target_os = "linux")))]
mod platform {
    use std::sync::Arc;

    pub struct PlatformWatcher;

    impl PlatformWatcher {
        pub fn new(_callback: Arc<dyn Fn(Vec<String>) + Send + Sync>) -> Self {
            Self
        }

        pub fn set_directories(&mut self, _raw_paths: &[String]) {}
    }
}

pub struct DirectoryWatcher {
    inner: Mutex<platform::PlatformWatcher>,
}

impl DirectoryWatcher {
    pub fn new<F>(callback: F) -> Self
    where
        F: Fn(Vec<String>) + Send + Sync + 'static,
    {
        Self {
            inner: Mutex::new(platform::PlatformWatcher::new(Arc::new(callback))),
        }
    }

    pub fn set_watched_directories(&self, raw_paths: &[String]) {
        if let Ok(mut guard) = self.inner.lock() {
            guard.set_directories(raw_paths);
        }
    }
}
