import re
from pathlib import Path


def format_album_folders(root_dir: str, dry_run: bool = True) -> None:
    root = Path(root_dir)
    if not root.is_dir():
        raise NotADirectoryError(f"Папка не найдена: {root}")

    # Ищем папки вида "YYYY - Название" (учитываем обычный дефис и длинное тире)
    pattern = re.compile(r"^(\d{4})\s*[-–—]\s*(.+)$")

    for folder in sorted(root.iterdir()):
        if not folder.is_dir():
            continue

        match = pattern.match(folder.name)
        if not match:
            continue

        year, title = match.groups()
        new_name = f"{title.strip()} [{year}]"
        target = folder.with_name(new_name)

        if target.exists():
            print(f"[SKIP] Уже существует: {target.name}")
            continue

        if dry_run:
            print(f"[DRY-RUN] {folder.name}  -->  {target.name}")
        else:
            folder.rename(target)
            print(f"[OK] {folder.name}  -->  {target.name}")


if __name__ == "__main__":
    format_album_folders(
        root_dir=r"Z:\Music\Kakkmaddafakka",
        dry_run=False,  # Сначала запустите так для проверки, затем поменяйте на False
    )
