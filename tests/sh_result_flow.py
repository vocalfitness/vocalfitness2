# Shadowing result screen (routed attempt) + word compare timing. Used by browser_automation (paste body).
import json
base = "https://canonical-voice-lab.preview.emergentagent.com"
SAMPLE = open("/app/test_reports/sample_attempt_p0-3.json").read()
FAKE_MIC = """
(() => { const orig = navigator.mediaDevices && navigator.mediaDevices.getUserMedia;
  navigator.mediaDevices.getUserMedia = async () => { const c = new AudioContext(); const o = c.createOscillator(); o.frequency.value = 180;
    const d = c.createMediaStreamDestination(); o.connect(d); o.start(); return d.stream; }; })();
"""
