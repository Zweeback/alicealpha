import unittest
from server import Studio

class StudioTests(unittest.TestCase):
    def test_gps_is_private_by_default(self):
        s=Studio(); s.update({"gps":{"lat":51.5,"lon":7.4}})
        self.assertIsNone(s.public()["gps"])
    def test_public_gps_is_rounded_when_enabled(self):
        s=Studio(); s.update({"modules":{"map":True},"gps":{"lat":51.51234,"lon":7.41234}})
        self.assertEqual(s.public()["gps"],{"lat":51.51,"lon":7.41})
    def test_disabled_music_hidden(self):
        s=Studio(); s.update({"track":{"title":"Test","artist":"Artist"},"modules":{"music":False}})
        self.assertIsNone(s.public()["track"])
    def test_invalid_gps_rejected(self):
        s=Studio()
        with self.assertRaises(ValueError): s.update({"gps":{"lat":999,"lon":0}})
    def test_heartbeat_expires(self):
        s=Studio(); s.update({"heartbeat":True}, now=100)
        self.assertTrue(s.public(now=110)["connected"])
        self.assertFalse(s.public(now=131)["connected"])
    def test_chat_bounded(self):
        s=Studio()
        for i in range(60): s.update({"chat":{"name":"Test","text":str(i)}})
        self.assertEqual(len(s.public()["chat"]),30)
if __name__=="__main__": unittest.main()
