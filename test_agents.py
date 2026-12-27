import io, unittest, json
from unittest.mock import patch
import agents as desk

class TestAgents(unittest.TestCase):
    def run_request(self, data, origin=desk.ORIGIN):
        raw=json.dumps(data).encode()
        h=object.__new__(desk.Agents)
        h.path='/api'
        h.headers={'Origin':origin,'Host':desk.ORIGIN[7:],'X-Lumo':'local','Content-Length':str(len(raw))}
        h.rfile=io.BytesIO(raw)
        h.send_error=lambda x:setattr(h,'result',x)
        h.respond=lambda x,_:setattr(h,'result',json.loads(x))
        h.do_POST()
        return h.result

    @patch('agents.ollama')
    def test_api(self, server):
        tags={'models':[{'name':'test'},{'name':'remote-cloud'}]}
        server.side_effect=[tags,tags,{'message':{'content':'hello'}}]
        self.assertEqual(self.run_request({},'https://example.org'),403)
        self.assertEqual(self.run_request({}),{'models':['test']})
        self.assertEqual(self.run_request({'model':'test','messages':[]}),{"reply":"hello","tokens":0})
