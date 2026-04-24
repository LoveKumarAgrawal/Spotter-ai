import sys, os
sys.path.insert(0, '.')
os.environ['DJANGO_SETTINGS_MODULE'] = 'spotter_ai.settings'
import django; django.setup()
from trips.hos_algorithm import simulate_trip
from trips.log_generator import generate_log_image

# Long trip: LA to Chicago (2000mi) + Chicago to NYC (790mi), 50h cycle used
days = simulate_trip(2000, 790, 50)
print(f'Total days: {len(days)}')
for d in days:
    events = d['events']
    day_num = d['day_number']
    total_driving = sum(e['end_hour'] - e['start_hour'] for e in events if e['status'] == 'DRIVING')
    total_od = sum(e['end_hour'] - e['start_hour'] for e in events if e['status'] == 'ON_DUTY')
    total_sleep = sum(e['end_hour'] - e['start_hour'] for e in events if e['status'] in ('SLEEPER', 'OFF_DUTY'))
    print(f'  Day {day_num}: {len(events)} events | drive={total_driving:.1f}h | on_duty={total_od:.1f}h | rest={total_sleep:.1f}h')
    for e in events:
        status = e['status']
        note = e['note']
        s = e['start_hour']
        en = e['end_hour']
        print(f'    {status:10s} {s:5.2f}h - {en:5.2f}h  [{note}]')

    # Generate image
    png = generate_log_image(day_num, events)
    path = f'assets/long_trip_day{day_num}.png'
    with open(path, 'wb') as f:
        f.write(png)
    print(f'  --> Saved {path}')
