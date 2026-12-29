import io, unittest, json
from unittest.mock import patch
import agents as desk

class TestAgents(unittest.TestCase):
    def run_request(self, data, origin=desk.ORIGIN, raw=None, length=None):
        raw=json.dumps(data).encode() if raw is None else raw
        h=object.__new__(desk.Agents)
        h.path='/api'
        h.headers={'Origin':origin,'Host':desk.ORIGIN[7:],'X-Lumo':'local','Content-Length':str(len(raw)) if length is None else length}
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

    @patch('agents.ollama')
    def test_invalid_requests_do_not_contact_ollama(self, server):
        for invalid in (None, [], 'text', {'model': 'test'},
                        {'model': [], 'messages': []},
                        {'model': 'test', 'messages': 'text'},
                        {'model': 'test', 'messages': [None]},
                        {'model': 'test', 'messages': [{'role': 'tool', 'content': 'text'}]},
                        {'model': 'test', 'messages': [{'role': 'user', 'content': []}]}):
            with self.subTest(invalid=invalid):
                self.assertEqual(self.run_request(invalid), 400)
        self.assertEqual(self.run_request({}, raw=b'not json'), 400)
        self.assertEqual(self.run_request({}, length='invalid'), 400)
        self.assertEqual(self.run_request({'model': 'test', 'messages': [
            {'role': 'user', 'content': 'x' * 24001}]}), 413)
        server.assert_not_called()

    @patch('agents.ollama')
    def test_forward_only_text_fields(self, server):
        server.side_effect = [{'models': [{'name': 'test'}]},
                              {'message': {'content': 'done'}}]
        message = {'role': 'user', 'content': 'x' * 24000}
        self.assertEqual(self.run_request({'model': 'test',
            'messages': [{**message, 'images': ['unused']}]}),
            {'reply': 'done', 'tokens': 0})
        self.assertEqual(server.call_args.args[1]['messages'], [message])

    @patch('agents.ollama')
    def test_upstream_failure(self, server):
        server.side_effect = OSError('unavailable')
        self.assertEqual(self.run_request({}), 502)
