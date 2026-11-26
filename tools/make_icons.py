"""Generate the PWA icons from simple shapes. Run: python tools/make_icons.py"""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ICONS = ROOT / "icons"
GREEN = (46, 125, 79, 255)
CREAM = (255, 253, 247, 255)


def draw_icon(size: int, maskable: bool) -> Image.Image:
    scale = 4
    s = size * scale
    image = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)

    if maskable:
        draw.rectangle([0, 0, s, s], fill=GREEN)
        # Keep the bag inside the maskable safe zone.
        bag_w = s * 0.36
        bag_h = s * 0.27
        bag_x = (s - bag_w) / 2
        bag_y = s * 0.45
        handle_w = bag_w * 0.50
        handle_top = s * 0.35
    else:
        draw.rounded_rectangle([0, 0, s - 1, s - 1], radius=s * 0.22, fill=GREEN)
        bag_w = s * 0.40
        bag_h = s * 0.32
        bag_x = (s - bag_w) / 2
        bag_y = s * 0.43
        handle_w = bag_w * 0.50
        handle_top = s * 0.33

    handle_x = (s - handle_w) / 2
    handle_bottom = bag_y
    # Handle is drawn first so the bag body hides its ends.
    draw.arc(
        [handle_x, handle_top, handle_x + handle_w, handle_bottom + (handle_bottom - handle_top)],
        start=180,
        end=360,
        fill=CREAM,
        width=max(1, int(s * 0.032)),
    )

    draw.rounded_rectangle(
        [bag_x, bag_y, bag_x + bag_w, bag_y + bag_h],
        radius=s * 0.045,
        fill=CREAM,
    )

    # One small list line inside the bag.
    line_w = bag_w * 0.42
    line_h = max(1, int(s * 0.018))
    draw.rounded_rectangle(
        [
            (s - line_w) / 2,
            bag_y + bag_h * 0.52,
            (s + line_w) / 2,
            bag_y + bag_h * 0.52 + line_h,
        ],
        radius=line_h / 2,
        fill=GREEN,
    )

    return image.resize((size, size), Image.LANCZOS)


def main() -> None:
    ICONS.mkdir(exist_ok=True)
    draw_icon(192, False).save(ICONS / "icon-192.png")
    draw_icon(512, False).save(ICONS / "icon-512.png")
    draw_icon(512, True).save(ICONS / "icon-maskable-512.png")
    print("Wrote icons to", ICONS)


if __name__ == "__main__":
    main()
