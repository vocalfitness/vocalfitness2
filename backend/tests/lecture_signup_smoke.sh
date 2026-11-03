#!/bin/bash
API=$(grep REACT_APP_BACKEND_URL /app/frontend/.env | cut -d= -f2)
j() { python3 -c "import sys,json;d=json.load(sys.stdin);print($1)"; }
curl -s -m 10 $API/api/lectures/public/sound-of-authority | j "list(d.keys())"
curl -s -m 20 -X POST $API/api/lectures/sound-of-authority/register -H "Content-Type: application/json" -d '{"full_name":"Giulia Test","email":"TEST_giulia.lecture@example.com","password":"Lecture2026!","degree_course":"STEC","university":"Insubria"}' | head -c 160; echo
curl -s -m 20 -o /dev/null -w "dup %{http_code}\n" -X POST $API/api/lectures/sound-of-authority/register -H "Content-Type: application/json" -d '{"full_name":"Giulia Test","email":"test_giulia.lecture@example.com","password":"Lecture2026!","degree_course":"STEC","university":"Insubria"}'
curl -s -m 10 -o /dev/null -w "badpw %{http_code}\n" -X POST $API/api/lectures/sound-of-authority/register -H "Content-Type: application/json" -d '{"full_name":"X Y","email":"x@y.com","password":"short","degree_course":"STEC","university":"Insubria"}'
T=$(curl -s -m 10 -X POST $API/api/auth/login -H "Content-Type: application/json" -d '{"username":"Test_Giulia.Lecture@example.com","password":"Lecture2026!"}' | j "d['access_token']")
for u in lectures lectures/sound-of-authority members/folders members/content; do curl -s -m 10 -o /dev/null -w "$u %{http_code}\n" $API/api/$u -H "Authorization: Bearer $T"; done
C=$(curl -s -m 10 -X POST $API/api/auth/login -H 'Content-Type: application/json' -d '{"username":"mario.rossi","password":"VocalTest2026!"}' | j "d['access_token']")
curl -s -m 10 -o /dev/null -w "client folders %{http_code}\n" $API/api/members/folders -H "Authorization: Bearer $C"
