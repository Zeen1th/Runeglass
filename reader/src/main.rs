//! Text reader used by the overlay.
//!
//! Requests arrive on stdin as nine little-endian u32 values:
//! `op id width height x y w h scale`. `op` 1 is followed by `width * height * 4` BGRA bytes and
//! becomes the current frame; `op` 2 reads a region of the current frame again.
//! `op` 3 brings `width` pictures of items in `height` bytes, each as `w h watched family` and its
//! RGBA pixels; `op` 4 is followed by a frame like `op` 1 and looks for those items in the window of
//! ritual rewards.
//! Each answer is one line of JSON on stdout. The program never touches the disk, the network or
//! any other process, and exits when stdin closes.

mod image;
mod ritual;

use image::{frame_bytes, Frame, Rect};
use ritual::{Favours, Template, CELL};
use serde::Serialize;
use std::io::{self, BufReader, Read, Write};
use std::time::Instant;
use windows::core::{Interface, Result as WinResult, HSTRING};
use windows::Globalization::Language;
use windows::Graphics::Imaging::{BitmapPixelFormat, SoftwareBitmap};
use windows::Media::Ocr::OcrEngine;
use windows::Storage::Streams::{Buffer, IBuffer};
use windows::Win32::System::WinRT::IBufferByteAccess;

const OP_FRAME: u32 = 1;
const OP_REGION: u32 = 2;
const OP_PICTURES: u32 = 3;
const OP_LOOK: u32 = 4;
/// Far more than every item of every kind.
const MAX_PICTURES_BYTES: u32 = 256 << 20;

#[derive(Serialize)]
struct Line {
    text: String,
    x: f32,
    y: f32,
    w: f32,
    h: f32,
}

#[derive(Serialize)]
#[serde(untagged)]
enum Answer {
    Lines { id: u32, ms: u128, lines: Vec<Line> },
    Looked { id: u32, ms: u128, favours: Option<Favours> },
    Error { id: u32, error: String },
}

struct Request {
    op: u32,
    id: u32,
    width: u32,
    height: u32,
    region: Rect,
    scale: u32,
}

fn read_request(input: &mut impl Read) -> io::Result<Request> {
    let mut bytes = [0u8; 36];
    input.read_exact(&mut bytes)?;
    let v: Vec<u32> = bytes
        .chunks_exact(4)
        .map(|c| u32::from_le_bytes([c[0], c[1], c[2], c[3]]))
        .collect();
    Ok(Request {
        op: v[0],
        id: v[1],
        width: v[2],
        height: v[3],
        region: Rect { x: v[4], y: v[5], w: v[6], h: v[7] },
        scale: v[8],
    })
}

fn read_pictures(count: u32, bytes: &[u8]) -> Option<Vec<Template>> {
    let mut rest = bytes;
    let mut pictures = Vec::new();
    for _ in 0..count {
        let head = rest.get(..16)?;
        let v: Vec<u32> = head
            .chunks_exact(4)
            .map(|c| u32::from_le_bytes([c[0], c[1], c[2], c[3]]))
            .collect();
        if v[0] > 4 || v[1] > 4 {
            return None;
        }
        let (w, h) = (v[0] as usize, v[1] as usize);
        let end = 16 + w * h * CELL * CELL * 4;
        pictures.push(Template::new(w, h, v[2] != 0, v[3], rest.get(16..end)?)?);
        rest = &rest[end..];
    }
    rest.is_empty().then_some(pictures)
}

fn to_buffer(pixels: &[u8]) -> WinResult<IBuffer> {
    let buffer = Buffer::Create(pixels.len() as u32)?;
    buffer.SetLength(pixels.len() as u32)?;
    let access: IBufferByteAccess = buffer.cast()?;
    // SAFETY: the buffer was just created with exactly `pixels.len()` bytes and is not shared.
    unsafe {
        std::ptr::copy_nonoverlapping(pixels.as_ptr(), access.Buffer()?, pixels.len());
    }
    buffer.cast()
}

fn recognise(engine: &OcrEngine, frame: &Frame, r: Rect, scale: u32) -> WinResult<Vec<Line>> {
    let pixels = frame.crop_scale(r, scale);
    let bitmap = SoftwareBitmap::CreateCopyFromBuffer(
        &to_buffer(&pixels)?,
        BitmapPixelFormat::Gray8,
        (r.w * scale) as i32,
        (r.h * scale) as i32,
    )?;
    let result = engine.RecognizeAsync(&bitmap)?.get()?;
    let k = scale as f32;
    let mut lines = Vec::new();
    for line in result.Lines()? {
        let (mut left, mut top, mut right, mut bottom) = (f32::MAX, f32::MAX, 0f32, 0f32);
        for word in line.Words()? {
            let b = word.BoundingRect()?;
            left = left.min(b.X);
            top = top.min(b.Y);
            right = right.max(b.X + b.Width);
            bottom = bottom.max(b.Y + b.Height);
        }
        if right <= left {
            continue;
        }
        lines.push(Line {
            text: line.Text()?.to_string(),
            x: r.x as f32 + left / k,
            y: r.y as f32 + top / k,
            w: (right - left) / k,
            h: (bottom - top) / k,
        });
    }
    Ok(lines)
}

fn english_engine() -> Option<OcrEngine> {
    ["en-US", "en-GB", "en"].iter().find_map(|tag| {
        let language = Language::CreateLanguage(&HSTRING::from(*tag)).ok()?;
        OcrEngine::TryCreateFromLanguage(&language).ok()
    })
}

fn main() -> io::Result<()> {
    let engine = english_engine();
    let max_side = OcrEngine::MaxImageDimension().unwrap_or(2_600);
    let mut input = BufReader::with_capacity(1 << 20, io::stdin().lock());
    let mut output = io::stdout().lock();
    let mut frame: Option<Frame> = None;
    let mut pictures: Vec<Template> = Vec::new();

    loop {
        let req = match read_request(&mut input) {
            Ok(req) => req,
            Err(e) if e.kind() == io::ErrorKind::UnexpectedEof => return Ok(()),
            Err(e) => return Err(e),
        };
        let started = Instant::now();

        if req.op == OP_PICTURES {
            let mut bytes = Vec::new();
            if req.height <= MAX_PICTURES_BYTES {
                bytes.resize(req.height as usize, 0);
                input.read_exact(&mut bytes)?;
            }
            let Some(read) = read_pictures(req.width, &bytes) else {
                return send(&mut output, &Answer::Error { id: req.id, error: "bad-request".into() });
            };
            pictures = read;
            send(&mut output, &Answer::Looked { id: req.id, ms: 0, favours: None })?;
            continue;
        }

        if req.op == OP_FRAME || req.op == OP_LOOK {
            // After a bad size the byte stream cannot be trusted any more, so stop.
            let Some(size) = frame_bytes(req.width, req.height) else {
                return send(&mut output, &Answer::Error { id: req.id, error: "bad-request".into() });
            };
            let mut bgra = frame.take().map(|f| f.bgra).unwrap_or_default();
            bgra.resize(size, 0);
            input.read_exact(&mut bgra)?;
            frame = Some(Frame { width: req.width, height: req.height, bgra });
        } else if req.op != OP_REGION {
            return send(&mut output, &Answer::Error { id: req.id, error: "bad-request".into() });
        }

        if req.op == OP_LOOK {
            let favours = frame.as_ref().and_then(|f| ritual::look(f, &pictures));
            let ms = started.elapsed().as_millis();
            send(&mut output, &Answer::Looked { id: req.id, ms, favours })?;
            continue;
        }

        let answer = match (&engine, &frame) {
            (None, _) => Err("no-english".to_string()),
            (Some(engine), Some(f)) if f.contains(req.region) && (1..=4).contains(&req.scale) => {
                let longest = req.region.w.max(req.region.h);
                let scale = req.scale.min((max_side / longest).max(1));
                recognise(engine, f, req.region, scale).map_err(|e| e.message())
            }
            _ => Err("bad-request".to_string()),
        };
        let answer = match answer {
            Ok(lines) => Answer::Lines { id: req.id, ms: started.elapsed().as_millis(), lines },
            Err(error) => Answer::Error { id: req.id, error },
        };
        send(&mut output, &answer)?;
    }
}

fn send(output: &mut impl Write, answer: &Answer) -> io::Result<()> {
    serde_json::to_writer(&mut *output, answer)?;
    output.write_all(b"\n")?;
    output.flush()
}
