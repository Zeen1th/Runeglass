//! Finds chosen items in the window of ritual rewards ("Favours") by their pictures.
//!
//! The window is found by its title, which also tells where its grid of cells starts. Each occupied
//! cell is then compared with the pictures. Many items differ only by the colour of a glow, so a
//! match also has to beat every item that looks like it.

use crate::image::Frame;
use serde::Serialize;

/// Size of a cell in compared pictures. Everything is reduced to this first.
pub const CELL: usize = 28;
/// The game scales its windows with the height of the screen.
const CELL_PER_HEIGHT: f32 = 0.04868;
const COLUMNS: usize = 12;
const ROWS: usize = 10;

/// The word "Favours", at `CELL` pixels to a cell.
const TITLE: &[u8] = include_bytes!("favours.gray");
const TITLE_W: usize = 56;
const TITLE_H: usize = 11;
/// From the top left of the word to the top left of the grid, in cells.
const GRID_FROM_TITLE: (f32, f32) = (-5.009, 2.353);
const TITLE_MATCH: f32 = 0.72;

/// The right picture reaches 0.6 even when it is two pixels off.
const NOTHING_LIKE: f32 = 0.45;
/// Below this the pictures have too little in common.
const LOOKS_ALIKE: f32 = 0.72;
/// Different pictures reach 0.6, the right one 0.87 and more.
const CERTAIN: f32 = 0.8;
/// Where a cell lies between a picture (1) and its closest look-alike (0).
const CLEARLY_THIS: f32 = 0.7;
const CLEARLY_OTHER: f32 = 0.3;
/// The closest pair that can be told apart, two omens with a yellow and a green glow, is 0.035 apart.
const SAME_PICTURE: f32 = 0.015;
/// A look-alike that fits this much better is what lies there.
const CLEARLY_BETTER: f32 = 0.05;

/// Cells behind items the character can use, and cannot.
const BACKGROUNDS: [[f32; 3]; 2] = [[38.0, 3.0, 4.0], [4.0, 2.0, 42.0]];

/// Pixels in blue, green, red order.
type Picture = Vec<[f32; 3]>;

pub struct Template {
    /// In cells
    pub w: usize,
    pub h: usize,
    /// Look-alikes are only there to be compared with.
    pub watched: bool,
    /// Items that are drawn alike and may be mistaken for each other.
    pub family: u32,
    on: [Picture; BACKGROUNDS.len()],
}

impl Template {
    /// `rgba` holds `w * CELL` by `h * CELL` pixels.
    pub fn new(w: usize, h: usize, watched: bool, family: u32, rgba: &[u8]) -> Option<Self> {
        if !(1..=4).contains(&w) || !(1..=4).contains(&h) || rgba.len() != w * h * CELL * CELL * 4 {
            return None;
        }
        let on = BACKGROUNDS.map(|back| {
            rgba.chunks_exact(4)
                .map(|p| {
                    let a = p[3] as f32 / 255.0;
                    std::array::from_fn(|c| p[2 - c] as f32 * a + back[c] * (1.0 - a))
                })
                .collect()
        });
        Some(Self { w, h, watched, family, on })
    }
}

#[derive(Serialize, Debug, Clone, PartialEq)]
pub struct Find {
    /// Index of the picture
    pub item: usize,
    pub column: usize,
    pub row: usize,
    pub score: f32,
    /// False when a look-alike fits nearly as well
    pub sure: bool,
}

#[derive(Serialize, Debug)]
pub struct Favours {
    /// Top left of the grid and size of a cell, in pixels of the frame
    pub x: f32,
    pub y: f32,
    pub cell: f32,
    pub finds: Vec<Find>,
}

/// The frame reduced so that a cell is `cell` pixels wide.
struct Small {
    w: usize,
    px: Picture,
}

impl Small {
    /// Averages the area `x, y` and further, `step` source pixels to one pixel.
    fn of(frame: &Frame, x: f32, y: f32, step: f32, w: usize, h: usize) -> Self {
        let edges = |start: f32, count: usize, limit: u32| -> Vec<(usize, usize)> {
            (0..count)
                .map(|i| {
                    let from = (start + i as f32 * step).round().clamp(0.0, limit as f32 - 1.0);
                    let to = (start + (i + 1) as f32 * step).round().clamp(from + 1.0, limit as f32);
                    (from as usize, to as usize)
                })
                .collect()
        };
        let (xs, ys) = (edges(x, w, frame.width), edges(y, h, frame.height));
        let mut px = Vec::with_capacity(w * h);
        for &(top, bottom) in &ys {
            for &(left, right) in &xs {
                let mut sum = [0u32; 3];
                for row in top..bottom {
                    let start = (row * frame.width as usize + left) * 4;
                    for p in frame.bgra[start..start + (right - left) * 4].chunks_exact(4) {
                        for c in 0..3 {
                            sum[c] += p[c] as u32;
                        }
                    }
                }
                let n = ((bottom - top) * (right - left)) as f32;
                px.push(sum.map(|v| v as f32 / n));
            }
        }
        Self { w, px }
    }

    fn gray(&self) -> Vec<f32> {
        self.px.iter().map(|p| p[0] * 0.114 + p[1] * 0.587 + p[2] * 0.299).collect()
    }
}

/// How alike two pictures are regardless of brightness and contrast, from -1 to 1.
fn alike(a: impl Iterator<Item = f32> + Clone, b: impl Iterator<Item = f32> + Clone) -> f32 {
    let (mut n, mut sa, mut sb, mut saa, mut sbb, mut sab) = (0f32, 0f32, 0f32, 0f32, 0f32, 0f32);
    for (p, q) in a.zip(b) {
        n += 1.0;
        sa += p;
        sb += q;
        saa += p * p;
        sbb += q * q;
        sab += p * q;
    }
    let spread = (saa - sa * sa / n) * (sbb - sb * sb / n);
    if spread < 1.0 {
        return 0.0;
    }
    (sab - sa * sb / n) / spread.sqrt()
}

/// Every second pixel of the title is enough to find where it could be.
fn title_at(gray: &[f32], width: usize, x: usize, y: usize, skip: usize) -> f32 {
    let rows = (0..TITLE_H).step_by(skip);
    let cols = move || (0..TITLE_W).step_by(skip);
    alike(
        rows.clone().flat_map(move |r| cols().map(move |c| TITLE[r * TITLE_W + c] as f32)),
        rows.flat_map(move |r| cols().map(move |c| gray[(y + r) * width + x + c])),
    )
}

/// Top left of the grid and size of a cell.
fn find_grid(frame: &Frame) -> Option<(f32, f32, f32)> {
    let cell = frame.height as f32 * CELL_PER_HEIGHT;
    let step = cell / CELL as f32;
    let (w, h) = ((frame.width as f32 / step) as usize, (frame.height as f32 / step) as usize);
    // The title is near the top of a window that is as tall as half the screen.
    let h = h / 2;
    if w <= TITLE_W || h <= TITLE_H {
        return None;
    }
    let gray = Small::of(frame, 0.0, 0.0, step, w, h).gray();
    let mut places = Vec::new();
    for y in 0..h - TITLE_H {
        for x in (0..w - TITLE_W).step_by(2) {
            let score = title_at(&gray, w, x, y, 2);
            if score > 0.35 {
                places.push((score, x, y));
            }
        }
    }
    places.sort_by(|a, b| b.0.total_cmp(&a.0));
    // Reduced again around each place in thirds of a pixel: the letters are only a few pixels thick.
    let mut best = (0f32, 0f32, 0f32);
    for &(_, x, y) in places.iter().take(24) {
        for third in 0..9 {
            let (fx, fy) = ((third % 3) as f32 / 3.0, (third / 3) as f32 / 3.0);
            let (left, top) = ((x as f32 - 2.0).max(0.0) + fx, (y as f32 - 2.0).max(0.0) + fy);
            let (w, h) = (TITLE_W + 4, TITLE_H + 4);
            let near = Small::of(frame, left * step, top * step, step, w, h).gray();
            for dy in 0..=4 {
                for dx in 0..=4 {
                    let score = title_at(&near, w, dx, dy, 1);
                    if score > best.0 {
                        best = (score, left + dx as f32, top + dy as f32);
                    }
                }
            }
        }
    }
    let (score, x, y) = best;
    (score >= TITLE_MATCH).then_some((
        x * step + GRID_FROM_TITLE.0 * cell,
        y * step + GRID_FROM_TITLE.1 * cell,
        cell,
    ))
}

/// Pixels of an item that count: not its frame, nor the stack size of small ones.
fn counts(t: &Template, x: usize, y: usize) -> bool {
    let (w, h) = (t.w * CELL, t.h * CELL);
    if x < 2 || y < 2 || x >= w - 2 || y >= h - 2 {
        return false;
    }
    if t.w == 1 && t.h == 1 {
        return !(x < 8 && y < 11);
    }
    !((x < 4 || x >= w - 4) && (y < 4 || y >= h - 4))
}

struct Fit {
    score: f32,
    back: usize,
    /// Where it fits best, in pixels of `Small`
    x: usize,
    y: usize,
}

fn fit(area: &Small, t: &Template, back: usize, x: usize, y: usize) -> f32 {
    // Joint over the colours, with the mean of each taken out, so a tint counts as a difference.
    let (mut n, mut sa, mut sb) = (0f32, [0f32; 3], [0f32; 3]);
    let (mut saa, mut sbb, mut sab) = (0f32, 0f32, 0f32);
    for r in 0..t.h * CELL {
        for c in 0..t.w * CELL {
            if !counts(t, c, r) {
                continue;
            }
            let (a, b) = (t.on[back][r * t.w * CELL + c], area.px[(y + r) * area.w + x + c]);
            n += 1.0;
            for k in 0..3 {
                sa[k] += a[k];
                sb[k] += b[k];
                saa += a[k] * a[k];
                sbb += b[k] * b[k];
                sab += a[k] * b[k];
            }
        }
    }
    for k in 0..3 {
        saa -= sa[k] * sa[k] / n;
        sbb -= sb[k] * sb[k] / n;
        sab -= sa[k] * sb[k] / n;
    }
    if saa * sbb < 1.0 {
        return 0.0;
    }
    sab / (saa * sbb).sqrt()
}

/// Room around the grid, because its place is only known to about a pixel.
const SLACK: usize = 2;

fn best_fit(area: &Small, t: &Template, column: usize, row: usize) -> Fit {
    let mut best = Fit { score: -1.0, back: 0, x: 0, y: 0 };
    for back in 0..BACKGROUNDS.len() {
        // Most pictures are nothing like the cell, which a look in the middle already tells.
        if fit(area, t, back, column * CELL + SLACK, row * CELL + SLACK) < NOTHING_LIKE {
            continue;
        }
        for y in row * CELL..=row * CELL + 2 * SLACK {
            for x in column * CELL..=column * CELL + 2 * SLACK {
                let score = fit(area, t, back, x, y);
                if score > best.score {
                    best = Fit { score, back, x, y };
                }
            }
        }
    }
    best
}

/// Where the cell lies on the line from picture `other` (0) to picture `this` (1).
fn leaning(area: &Small, this: &Template, other: &Template, at: &Fit) -> f32 {
    let (mut along, mut length) = (0f32, 0f32);
    let (a, b) = (&this.on[at.back], &other.on[at.back]);
    // The game draws the picture a little brighter or darker than it is stored.
    let (mut seen, mut stored) = (0f32, 0f32);
    let each = |f: &mut dyn FnMut([f32; 3], [f32; 3], [f32; 3])| {
        for r in 0..this.h * CELL {
            for c in 0..this.w * CELL {
                if counts(this, c, r) {
                    let i = r * this.w * CELL + c;
                    f(a[i], b[i], area.px[(at.y + r) * area.w + at.x + c]);
                }
            }
        }
    };
    each(&mut |p, _, q| {
        for k in 0..3 {
            seen += q[k];
            stored += p[k];
        }
    });
    let gain = seen / stored.max(1.0);
    each(&mut |p, o, q| {
        for k in 0..3 {
            let apart = p[k] - o[k];
            along += (q[k] / gain - o[k]) * apart;
            length += apart * apart;
        }
    });
    if length < 1.0 {
        return 0.5;
    }
    along / length
}

fn is_occupied(area: &Small, column: usize, row: usize) -> bool {
    // Empty cells are black; behind an item they are dark blue or dark red.
    let at = |x: usize, y: usize| area.px[(row * CELL + SLACK + y) * area.w + column * CELL + SLACK + x];
    let tinted = (3..CELL - 3)
        .flat_map(|i| [at(i, 3), at(i, CELL - 4), at(3, i), at(CELL - 4, i)])
        .filter(|p| p[0].max(p[2]) > p[1] + 9.0)
        .count();
    tinted > CELL / 2
}

/// `None` when the window is not open.
pub fn look(frame: &Frame, templates: &[Template]) -> Option<Favours> {
    let (x, y, cell) = find_grid(frame)?;
    let step = cell / CELL as f32;
    let slack = SLACK as f32 * step;
    let area = Small::of(
        frame,
        x - slack,
        y - slack,
        step,
        COLUMNS * CELL + 2 * SLACK,
        ROWS * CELL + 2 * SLACK,
    );

    let mut finds: Vec<Find> = Vec::new();
    for row in 0..ROWS {
        for column in 0..COLUMNS {
            if !is_occupied(&area, column, row) {
                continue;
            }
            let fits = |t: &Template| column + t.w <= COLUMNS && row + t.h <= ROWS;
            let best = templates
                .iter()
                .enumerate()
                .filter(|(_, t)| t.watched && fits(t))
                .map(|(i, t)| (i, best_fit(&area, t, column, row)))
                .max_by(|a, b| a.1.score.total_cmp(&b.1.score));
            let Some((item, at)) = best else { continue };
            if at.score < LOOKS_ALIKE {
                continue;
            }
            let this = &templates[item];
            let rivals: Vec<&Template> = templates
                .iter()
                .enumerate()
                .filter(|(i, t)| *i != item && t.family == this.family && (t.w, t.h) == (this.w, this.h))
                .map(|(_, t)| t)
                .collect();
            if rivals.iter().any(|t| best_fit(&area, t, column, row).score > at.score + CLEARLY_BETTER) {
                continue;
            }
            let lean = rivals
                .iter()
                .map(|t| (t, fit(&area, t, at.back, at.x, at.y)))
                .filter(|(_, score)| *score > at.score - 0.2)
                // Some items share one picture, or nearly.
                .map(|(t, score)| if (score - at.score).abs() < SAME_PICTURE { 0.5 } else { leaning(&area, this, t, &at) })
                .fold(1f32, f32::min);
            if lean < CLEARLY_OTHER {
                continue;
            }
            finds.push(Find {
                item,
                column,
                row,
                score: at.score,
                sure: at.score >= CERTAIN && lean >= CLEARLY_THIS,
            });
        }
    }
    Some(Favours { x, y, cell, finds })
}

#[cfg(test)]
mod tests {
    use super::*;

    const HEIGHT: u32 = 1080;

    /// A round item with a glow of the given colour in its corner.
    fn picture(w: usize, h: usize, glow: [u8; 3]) -> Vec<u8> {
        let (pw, ph) = ((w * CELL) as f32, (h * CELL) as f32);
        (0..h * CELL)
            .flat_map(|y| (0..w * CELL).map(move |x| (x as f32, y as f32)))
            .flat_map(|(x, y)| {
                let from = |cx: f32, cy: f32| ((x / pw - cx).powi(2) + (y / ph - cy).powi(2)).sqrt();
                if from(0.7, 0.7) < 0.14 {
                    [glow[0], glow[1], glow[2], 255]
                } else if from(0.5, 0.5) < 0.4 {
                    let shade = 70 + ((x * 0.9 + y * 0.4) as u32 % 23 * 6) as u8;
                    [shade, shade - 12, shade - 30, 255]
                } else {
                    [0; 4]
                }
            })
            .collect()
    }

    fn window(items: &[(usize, usize, usize, usize, &[u8])]) -> Frame {
        let cell = HEIGHT as f32 * CELL_PER_HEIGHT;
        let step = cell / CELL as f32;
        let (left, top) = (500.0, 60.0);
        let grid = (left + GRID_FROM_TITLE.0 * cell, top + GRID_FROM_TITLE.1 * cell);
        let mut frame = Frame { width: 1920, height: HEIGHT, bgra: vec![12; 1920 * HEIGHT as usize * 4] };
        let mut paint = |x0: f32, y0: f32, w: usize, h: usize, at: &dyn Fn(usize, usize) -> [f32; 3]| {
            for y in 0..(h as f32 * step) as usize {
                for x in 0..(w as f32 * step) as usize {
                    let p = at((x as f32 / step) as usize, (y as f32 / step) as usize);
                    let i = ((y0 as usize + y) * 1920 + x0 as usize + x) * 4;
                    (0..3).for_each(|c| frame.bgra[i + c] = p[c] as u8);
                }
            }
        };
        paint(left, top, TITLE_W, TITLE_H, &|x, y| [TITLE[y * TITLE_W + x] as f32; 3]);
        for &(column, row, w, h, rgba) in items {
            let t = Template::new(w, h, true, 0, rgba).unwrap();
            let (x, y) = (grid.0 + column as f32 * cell, grid.1 + row as f32 * cell);
            paint(x, y, w * CELL, h * CELL, &|x, y| t.on[row % 2][y * w * CELL + x]);
        }
        frame
    }

    const BLUE: [u8; 3] = [30, 40, 250];
    const CYAN: [u8; 3] = [40, 220, 240];

    #[test]
    fn finds_an_item_and_tells_look_alikes_apart() {
        let (blue, cyan) = (picture(1, 1, BLUE), picture(1, 1, CYAN));
        let belt = picture(2, 1, BLUE);
        let frame = window(&[(3, 2, 1, 1, &blue), (5, 3, 1, 1, &cyan), (0, 9, 2, 1, &belt)]);
        let pictures = [
            Template::new(1, 1, true, 1, &blue).unwrap(),
            Template::new(1, 1, false, 1, &cyan).unwrap(),
            Template::new(2, 1, true, 2, &belt).unwrap(),
        ];
        let found = look(&frame, &pictures).unwrap();
        let places: Vec<_> = found.finds.iter().map(|f| (f.item, f.column, f.row, f.sure)).collect();
        assert_eq!(places, vec![(0, 3, 2, true), (2, 0, 9, true)]);
    }

    #[test]
    fn is_not_sure_of_a_picture_two_items_share() {
        let blue = picture(1, 1, BLUE);
        let pictures = [true, false].map(|watched| Template::new(1, 1, watched, 1, &blue).unwrap());
        let found = look(&window(&[(0, 0, 1, 1, &blue)]), &pictures).unwrap();
        assert_eq!(found.finds.len(), 1);
        assert!(!found.finds[0].sure);
    }

    #[test]
    fn says_nothing_without_the_window() {
        let blank = Frame { width: 1920, height: HEIGHT, bgra: vec![40; 1920 * HEIGHT as usize * 4] };
        assert!(look(&blank, &[]).is_none());
        let tiny = Frame { width: 20, height: 20, bgra: vec![40; 1600] };
        assert!(look(&tiny, &[]).is_none());
        assert!(look(&window(&[]), &[]).unwrap().finds.is_empty());
    }

    #[test]
    fn pictures_of_the_wrong_size_are_refused() {
        assert!(Template::new(1, 1, true, 0, &[0; 8]).is_none());
        assert!(Template::new(0, 1, true, 0, &[]).is_none());
        assert!(Template::new(9, 1, true, 0, &[0; 8]).is_none());
    }
}
