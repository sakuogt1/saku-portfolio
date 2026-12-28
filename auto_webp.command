import time
from pathlib import Path
from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler
from convert_webp import process_image

# パスの設定（ご自身の環境に合わせて調整してください）
SOURCE_DIR = Path.home() / "Desktop/portfolio/cover art"
DEST_DIR = Path.home() / "Desktop/portfolio/webp cover art"

class ImageHandler(FileSystemEventHandler):
    def on_created(self, event):
        if not event.is_directory and event.src_path.lower().endswith(('.png', '.jpg', '.jpeg', '.tiff')):
            process_image(event.src_path, DEST_DIR)

if __name__ == "__main__":
    event_handler = ImageHandler()
    observer = Observer()
    observer.schedule(event_handler, str(SOURCE_DIR), recursive=False)
    observer.start()
    print(f"Monitoring: {SOURCE_DIR}")
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        observer.stop()
    observer.join()
