import sys
from pathlib import Path

from PIL import Image


def process_image(input_path, output_folder):
    try:
        output = Path(output_folder) / (Path(input_path).stem + ".webp")
        output.parent.mkdir(parents=True, exist_ok=True)
        with Image.open(input_path) as img:
            if img.width > 700:
                height = max(1, int(img.height * (700 / img.width)))
                img = img.resize((700, height), Image.Resampling.LANCZOS)
            img.save(output, "WEBP", quality=80)
        print(f"Converted: {output}")
    except Exception as error:
        print(f"Error converting {input_path}: {error}")


if __name__ == "__main__":
    destination = Path.home() / "Desktop/portfolio/webp cover art"
    for path in sys.argv[1:]:
        process_image(path, destination)
