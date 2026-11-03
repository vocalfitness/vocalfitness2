#!/bin/bash
API=$(grep REACT_APP_BACKEND_URL /app/frontend/.env | cut -d= -f2)
j() { python3 -c "import sys,json;d=json.load(sys.stdin);print($1)"; }
T=$(curl -s -m 10 -X POST $API/api/auth/login -H "Content-Type: application/json" -d '{"username":"test_giulia.lecture@example.com","password":"Lecture2026!"}' | j "d['access_token']")
A=$(curl -s -m 10 -X POST $API/api/auth/login -H "Content-Type: application/json" -d '{"username":"admin","password":"VocalFitness2026!"}' | j "d['access_token']")
curl -s -m 10 $API/api/lectures/sound-of-authority/me -H "Authorization: Bearer $T"; echo
head -c 20000 /dev/urandom > /tmp/a.webm
curl -s -m 30 -X POST $API/api/lectures/sound-of-authority/homework -H "Authorization: Bearer $T" -F "analysis=$(python3 -c "print('Analisi di prova del discorso con pause e discese finali. '*3)")" -F "video_url=https://www.youtube.com/watch?v=3PuHGKnboNY" -F "audio=@/tmp/a.webm;type=audio/webm" | head -c 250; echo
curl -s -m 20 -o /dev/null -w "my audio %{http_code} %{size_download}\n" $API/api/lectures/sound-of-authority/homework/audio -H "Authorization: Bearer $T"
curl -s -m 10 -o /dev/null -w "assess lecture-user (before event) %{http_code}\n" -X POST $API/api/lectures/sound-of-authority/assessment -H "Authorization: Bearer $T" -H "Content-Type: application/json" -d '{"message":"ciao"}'
curl -s -m 10 $API/api/admin/lectures/sound-of-authority/attendees -H "Authorization: Bearer $A" | j "[(r['name'],r['university'],r['homework']) for r in d][:3]"
curl -s -m 10 $API/api/admin/lectures/sound-of-authority/attendees.csv -H "Authorization: Bearer $A" | head -3
HW=$(curl -s -m 10 $API/api/admin/lectures/sound-of-authority/homework -H "Authorization: Bearer $A" | j "d[0]['id']")
curl -s -m 20 -o /dev/null -w "admin audio %{http_code} %{size_download}\n" $API/api/admin/lecture-homework/$HW/audio -H "Authorization: Bearer $A"
curl -s -m 10 -o /dev/null -w "attendees as lecture user %{http_code}\n" $API/api/admin/lectures/sound-of-authority/attendees -H "Authorization: Bearer $T"
curl -s -m 10 -o /dev/null -w "cron no auth %{http_code}\n" -X POST $API/api/cron/lecture-offers
S=$(grep WEBHOOK_CRON_SECRET /app/backend/.env | cut -d= -f2 | tr -d '"')
curl -s -m 10 -X POST $API/api/cron/lecture-offers -H "Authorization: Bearer $S" -H "Content-Type: application/json" -H "X-Webhook-Id: smoke-$(date +%s)" -d '{}'; echo
