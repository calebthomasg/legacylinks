"""Render the DFW overview from the Census TIGER/Line primary roads ZIP."""
import argparse
import hashlib
import json
import struct
from pathlib import Path
from zipfile import ZipFile

from PIL import Image, ImageDraw, ImageFont

SIZE = 768
WEST, SOUTH, EAST, NORTH = -98.0, 32.2, -96.0, 33.55
CITIES = {
    "Dallas": (-96.80, 32.78),
    "Fort Worth": (-97.33, 32.75),
    "Denton": (-97.13, 33.21),
    "Frisco": (-96.82, 33.15),
    "McKinney": (-96.62, 33.20),
    "Rockwall": (-96.46, 32.93),
    "Weatherford": (-97.80, 32.76),
    "Decatur": (-97.59, 33.23),
    "Waxahachie": (-96.85, 32.39),
    "Cleburne": (-97.39, 32.35),
    "Terrell": (-96.28, 32.74),
    "Arlington": (-97.11, 32.74),
}


def project(lon, lat):
    return (lon - WEST) * SIZE / (EAST - WEST), (NORTH - lat) * SIZE / (NORTH - SOUTH)


def draw_roads(draw, archive):
    with ZipFile(archive) as roads, roads.open("tl_2025_us_primaryroads.shp") as shp:
        shp.read(100)
        while header := shp.read(8):
            length = struct.unpack(">2i", header)[1] * 2
            record = shp.read(length)
            if struct.unpack_from("<i", record)[0] != 3:
                continue
            west, south, east, north, parts, points = struct.unpack_from("<4d2i", record, 4)
            if east < WEST or west > EAST or north < SOUTH or south > NORTH:
                continue
            starts = (*struct.unpack_from(f"<{parts}i", record, 44), points)
            pairs = list(struct.iter_unpack("<2d", record[44 + 4 * parts:]))
            for start, end in zip(starts, starts[1:]):
                draw.line([project(*point) for point in pairs[start:end]], fill="#b78f62", width=2)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("primary_roads_zip", type=Path)
    parser.add_argument("output_directory", type=Path)
    args = parser.parse_args()
    image = Image.new("RGB", (SIZE, SIZE), "#f5f1e6")
    draw = ImageDraw.Draw(image)
    draw_roads(draw, args.primary_roads_zip)
    font = ImageFont.load_default(size=17)
    for city, coords in CITIES.items():
        x, y = project(*coords)
        draw.ellipse((x - 2, y - 2, x + 2, y + 2), fill="#0f1d3a")
        draw.text((x, y + 5), city, anchor="mt", font=font, fill="#0f1d3a",
                  stroke_width=2, stroke_fill="#f5f1e6")

    pixels = b"".join(struct.pack("<H", (r >> 3) << 11 | (g >> 2) << 5 | b >> 3)
                      for r, g, b in image.getdata())
    args.output_directory.mkdir(parents=True, exist_ok=True)
    (args.output_directory / "dfw-overview-1.rgb565").write_bytes(pixels)
    metadata = {
        "width": SIZE,
        "height": SIZE,
        "format": "rgb565-le",
        "projection": "equirectangular",
        "bounds": dict(west=WEST, south=SOUTH, east=EAST, north=NORTH),
        "attribution": "U.S. Census Bureau, 2025 TIGER/Line",
        "source": "https://www2.census.gov/geo/tiger/TIGER2025/PRIMARYROADS/tl_2025_us_primaryroads.zip",
        "sha256": hashlib.sha256(pixels).hexdigest(),
    }
    (args.output_directory / "dfw-overview-1.json").write_text(json.dumps(metadata, indent=2) + "\n")


if __name__ == "__main__":
    main()
