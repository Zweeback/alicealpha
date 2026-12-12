import unittest
from control import State
class ControlTests(unittest.TestCase):
    def test_music_metadata(self):
        s=State(); s.update({"title":"Track","artist":"Artist"}, now=10)
        self.assertEqual(s.view(10)["title"],"Track")
    def test_location_is_opt_in(self):
        s=State(); s.update({"lat":51.51,"lon":7.49},now=10)
        self.assertIsNone(s.view(999)["location"])
    def test_location_delayed_and_coarse(self):
        s=State(); s.update({"map_enabled":True,"lat":51.51234,"lon":7.49321},now=10)
        self.assertIsNone(s.view(129)["location"])
        self.assertEqual(s.view(130)["location"],[51.51,7.49])
    def test_privacy_clears_location(self):
        s=State(); s.update({"map_enabled":True,"lat":51.51,"lon":7.49},now=10)
        s.update({"privacy":True},now=140)
        self.assertIsNone(s.view(999)["location"])
    def test_bad_location(self):
        s=State()
        with self.assertRaises(ValueError): s.update({"map_enabled":True,"lat":100,"lon":2},now=10)
    def test_no_fake_live_status(self):
        self.assertEqual(State().view(10)["video"],"not_connected")
if __name__=="__main__": unittest.main()
