import sys, os
sys.path.insert(0, '.')
os.environ['DJANGO_SETTINGS_MODULE'] = 'spotter_ai.settings'

import django
django.setup()

from trips.hos_algorithm import simulate_trip
from trips.log_generator import generate_log_image

# Test: Chicago → Indianapolis (181mi) → Columbus (175mi), 14h cycle used
days = simulate_trip(181, 175, 14)
print(f'Total days: {len(days)}')
for d in days:
    print(f'  Day {d["day_number"]}: {len(d["events"])} events')
    for e in d['events']:
        print(f'    {e["status"]:10s} {e["start_hour"]:5.2f}h - {e["end_hour"]:5.2f}h  [{e["note"]}]')

# Test log image generation
print('\nGenerating log images...')
for d in days:
    png = generate_log_image(d['day_number'], d['events'])
    path = f'assets/test_log_day{d["day_number"]}.png'
    with open(path, 'wb') as f:
        f.write(png)
    print(f'  Saved {path} ({len(png)} bytes)')
