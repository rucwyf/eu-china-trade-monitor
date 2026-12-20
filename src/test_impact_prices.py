import unittest
from datetime import date,timedelta
from impact_prices import windows,pack

class PriceTests(unittest.TestCase):
    def setUp(self):
        self.days=[(date(2020,1,1)+timedelta(days=i)).isoformat() for i in range(1000) if i%7<5]
    def test_lag_blocks(self):
        days=self.days
        self.assertEqual(list(windows(days,[days[0],days[12],days[310],days[-1]])),
                         [(0,264),(310,562),(len(days)-1,len(days)-1)])
        self.assertEqual(list(windows(days,['2100-01-01'])),[])
    def test_missing_does_not_shift_endpoint(self):
        days=self.days
        self.assertEqual(pack(days,[days[1]],{days[2]:21,days[4]:42,days[254]:33}),[[2,[21,0,42]]])
        self.assertEqual(pack(days,['2020-01-06'],{days[4]:21,days[5]:42}),[[5,[42]]])
