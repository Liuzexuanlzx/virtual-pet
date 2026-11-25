#!/usr/bin/env python3
from pathlib import Path
from PIL import Image, ImageChops
import json
import sys

current_dir = Path(sys.argv[1])
reference_dir = Path(sys.argv[2])
results = []
failed = []

for reference_path in sorted(reference_dir.glob('*.jpg')):
    current_path = current_dir / reference_path.name
    if not current_path.exists():
        failed.append(f'{reference_path.name}: missing current capture')
        continue
    reference = Image.open(reference_path).convert('RGB')
    current = Image.open(current_path).convert('RGB')
    if reference.size != current.size:
        failed.append(f'{reference_path.name}: size {current.size} != {reference.size}')
        continue
    background = reference.getpixel((2, 2))
    ref_mask = Image.new('L', reference.size)
    cur_mask = Image.new('L', current.size)
    ref_pixels = ref_mask.load()
    cur_pixels = cur_mask.load()
    width, height = reference.size
    for y in range(height):
        for x in range(width):
            r, g, b = reference.getpixel((x, y))
            if abs(r - background[0]) + abs(g - background[1]) + abs(b - background[2]) > 24:
                ref_pixels[x, y] = 255
            r, g, b = current.getpixel((x, y))
            if abs(r - background[0]) + abs(g - background[1]) + abs(b - background[2]) > 24:
                cur_pixels[x, y] = 255
    intersection = ImageChops.multiply(ref_mask, cur_mask)
    union = ImageChops.lighter(ref_mask, cur_mask)
    inter_area = sum(1 for value in intersection.getdata() if value)
    union_area = sum(1 for value in union.getdata() if value)
    iou = inter_area / union_area if union_area else 1.0
    diff = ImageChops.difference(reference, current)
    total_error = sum(sum(pixel) for pixel in diff.getdata())
    mae = total_error / (width * height * 3 * 255)
    bbox = ref_mask.getbbox()
    cur_bbox = cur_mask.getbbox()
    bbox_delta = 0.0
    if bbox and cur_bbox:
        bbox_delta = max(abs(a - b) for a, b in zip(bbox, cur_bbox))
    entry = {
        'image': reference_path.name,
        'iou': round(iou, 5),
        'mae': round(mae, 5),
        'bboxDelta': bbox_delta,
    }
    results.append(entry)
    if iou < 0.84 or mae > 0.025 or bbox_delta > 32:
        failed.append(f"{reference_path.name}: iou={iou:.4f}, mae={mae:.4f}, bboxDelta={bbox_delta}")

print(json.dumps({'comparisons': results, 'failed': failed}, indent=2))
if failed:
    print('\n'.join(failed), file=sys.stderr)
    sys.exit(1)
