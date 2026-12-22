//! Turns raw BGRA screenshots into the enlarged grayscale crops the recogniser reads best.

pub const MAX_SIDE: u32 = 16_384;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Rect {
    pub x: u32,
    pub y: u32,
    pub w: u32,
    pub h: u32,
}

pub struct Frame {
    pub width: u32,
    pub height: u32,
    pub bgra: Vec<u8>,
}

/// Bytes a frame of this size must have, or `None` when the size makes no sense.
pub fn frame_bytes(width: u32, height: u32) -> Option<usize> {
    if width == 0 || height == 0 || width > MAX_SIDE || height > MAX_SIDE {
        return None;
    }
    (width as usize).checked_mul(height as usize)?.checked_mul(4)
}

impl Frame {
    pub fn contains(&self, r: Rect) -> bool {
        r.w > 0
            && r.h > 0
            && r.x.checked_add(r.w).is_some_and(|right| right <= self.width)
            && r.y.checked_add(r.h).is_some_and(|bottom| bottom <= self.height)
    }

    fn gray(&self, r: Rect) -> Vec<u8> {
        let mut out = Vec::with_capacity(r.w as usize * r.h as usize);
        for y in r.y..r.y + r.h {
            let start = (y as usize * self.width as usize + r.x as usize) * 4;
            let row = &self.bgra[start..start + r.w as usize * 4];
            out.extend(row.chunks_exact(4).map(|p| {
                ((p[0] as u32 * 29 + p[1] as u32 * 150 + p[2] as u32 * 77) >> 8) as u8
            }));
        }
        out
    }

    /// Grayscale copy of `r`, contrast-stretched and enlarged `scale` times.
    pub fn crop_scale(&self, r: Rect, scale: u32) -> Vec<u8> {
        let mut gray = self.gray(r);
        gray_stretch(&mut gray);
        if scale <= 1 {
            return gray;
        }
        enlarge(&gray, r.w as usize, r.h as usize, scale as usize)
    }
}

/// Spreads the values so the darkest becomes 0 and the brightest 255.
pub fn gray_stretch(px: &mut [u8]) {
    let (lo, hi) = px
        .iter()
        .fold((255u8, 0u8), |(lo, hi), &v| (lo.min(v), hi.max(v)));
    if hi <= lo {
        return;
    }
    let range = (hi - lo) as u32;
    let table: Vec<u8> = (0..=255u32)
        .map(|v| (v.saturating_sub(lo as u32) * 255 / range).min(255) as u8)
        .collect();
    for v in px {
        *v = table[*v as usize];
    }
}

/// Bilinear enlargement, sampled at pixel centres.
fn enlarge(src: &[u8], w: usize, h: usize, scale: usize) -> Vec<u8> {
    let steps = |len: usize| -> Vec<(usize, usize, i32)> {
        (0..len * scale)
            .map(|i| {
                let pos = ((i as f32 + 0.5) / scale as f32 - 0.5).clamp(0.0, (len - 1) as f32);
                let a = pos as usize;
                (a, (a + 1).min(len - 1), ((pos - a as f32) * 256.0) as i32)
            })
            .collect()
    };
    let (xs, ys) = (steps(w), steps(h));
    let mut out = Vec::with_capacity(xs.len() * ys.len());
    for &(y0, y1, fy) in &ys {
        let (top, bottom) = (&src[y0 * w..y0 * w + w], &src[y1 * w..y1 * w + w]);
        out.extend(xs.iter().map(|&(x0, x1, fx)| {
            let mix = |row: &[u8]| row[x0] as i32 * (256 - fx) + row[x1] as i32 * fx;
            ((mix(top) * (256 - fy) + mix(bottom) * fy) >> 16) as u8
        }));
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn frame(width: u32, height: u32) -> Frame {
        let bgra = (0..width * height)
            .flat_map(|i| [i as u8, i as u8, i as u8, 255])
            .collect();
        Frame { width, height, bgra }
    }

    #[test]
    fn stretch_uses_the_full_range() {
        let mut px = vec![50, 100, 150];
        gray_stretch(&mut px);
        assert_eq!(px, vec![0, 127, 255]);
    }

    #[test]
    fn stretch_leaves_flat_images_alone() {
        let mut px = vec![90; 4];
        gray_stretch(&mut px);
        assert_eq!(px, vec![90; 4]);
    }

    #[test]
    fn crop_scale_has_the_requested_size() {
        let r = Rect { x: 1, y: 2, w: 5, h: 3 };
        assert_eq!(frame(10, 10).crop_scale(r, 3).len(), 5 * 3 * 9);
        assert_eq!(frame(10, 10).crop_scale(r, 1).len(), 5 * 3);
    }

    #[test]
    fn regions_must_stay_inside_the_frame() {
        let f = frame(10, 10);
        assert!(f.contains(Rect { x: 0, y: 0, w: 10, h: 10 }));
        assert!(!f.contains(Rect { x: 1, y: 0, w: 10, h: 10 }));
        assert!(!f.contains(Rect { x: u32::MAX, y: 0, w: 2, h: 2 }));
        assert!(!f.contains(Rect { x: 0, y: 0, w: 0, h: 1 }));
    }

    #[test]
    fn absurd_frame_sizes_are_refused() {
        assert_eq!(frame_bytes(2, 3), Some(24));
        assert_eq!(frame_bytes(0, 3), None);
        assert_eq!(frame_bytes(MAX_SIDE + 1, 1), None);
    }
}
