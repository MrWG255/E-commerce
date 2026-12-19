"""Local demo server. AI generation is opt-in and never publishes content."""
import argparse
import json
import os
import re
import threading
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent
FORMATS = ('note', 'video', 'blog', 'listing')
FIELDS = {
    'name': 80, 'audience': 160, 'benefits': 700, 'tone': 20,
    'language': 5, 'angle': 20, 'offer': 100, 'experience': 20,
}
TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
         '.svg': 'image/svg+xml', '.json': 'application/json'}
PUBLIC = re.compile(
    r'/(?:index|discover|ads|accounts|data)[.]html'
    r'|/assets/[A-Za-z0-9_-]+[.](?:js|css|svg)'
    r'|/lang/(?:en-us|zh-cn)[.]json'
)
AI_CONNECTION = {'provider': None, 'api_key': None, 'model': 'deepseek-flash'}
AI_LOCK = threading.Lock()


def valid_brief(brief):
    return (
        isinstance(brief, dict)
        and brief.keys() == FIELDS.keys()
        and all(
            isinstance(brief[key], str)
            and len(brief[key]) <= size
            and (key == 'offer' or brief[key].strip())
            for key, size in FIELDS.items()
        )
        and brief['language'] in ('en-us', 'zh-cn')
        and brief['tone'] in ('friendly', 'direct', 'professional')
        and brief['angle'] in ('problem', 'example', 'benefit')
        and brief['experience'] in ('first_person', 'brand_voice')
    )


def object_schema(fields):
    return {'type': 'object', 'properties': fields, 'required': list(fields),
            'additionalProperties': False}


def parse_drafts(response):
    if response.get('choices'):
        content = response['choices'][0].get('message', {}).get('content', '')
        try:
            drafts = json.loads(content)
        except (TypeError, json.JSONDecodeError) as error:
            raise ValueError('DeepSeek did not return JSON') from error
        if (
            isinstance(drafts, dict)
            and set(drafts) == set(FORMATS)
            and all(
                isinstance(draft, dict)
                and set(draft) == {'title', 'body'}
                and all(
                    isinstance(value, str) and value.strip() and len(value) <= 12000
                    for value in draft.values()
                )
                for draft in drafts.values()
            )
        ):
            return drafts
    raise ValueError('DeepSeek returned an invalid campaign')


def generate_deepseek(brief, api_key):
    language = 'simplified Chinese' if brief['language'] == 'zh-cn' else 'English'
    experience = (
        'Use a proposed first-person scenario that sounds natural for an ad draft. '
        'It must not claim a verified customer testimonial, named person, exact result, '
        'or independent review.'
        if brief['experience'] == 'first_person'
        else 'Use a clear brand voice and a practical use case without pretending to be a customer.'
    )
    schema = object_schema({
        format_name: object_schema({'title': {'type': 'string'}, 'body': {'type': 'string'}})
        for format_name in FORMATS
    })
    system = (
        'You are Auto, a careful campaign copywriter for digital products. '
        'Return exactly one JSON object matching the requested schema. '
        f'Write in {language}. {experience} '
        'Make the copy specific to the audience and product brief. '
        'Include concrete product features and a believable use context. '
        'Never invent prices, rankings, customer names, dates, statistics, certifications, '
        'or claims that are absent from the brief. Avoid medical, financial, or guaranteed claims. '
        'Use one clear call to action that uses the supplied offer when it exists. '
        'The social post should open like a creator welcoming their channel and sharing a recent find. '
        'The short video should contain four timestamped shots with spoken lines. '
        'The SEO blog should answer a practical question with three useful subheads. '
        'The product listing should have a concise title and feature bullets. '
        'Bodies are plain text. Do not add markdown fences around the JSON.'
    )
    payload = {
        'model': 'deepseek-flash',
        'thinking': {'type': 'disabled'},
        'messages': [
            {'role': 'system', 'content': system},
            {'role': 'user', 'content': json.dumps(brief, ensure_ascii=False)},
        ],
        'response_format': {'type': 'json_object'},
        'max_tokens': 6000,
        'stream': False,
    }
    request = Request(
        'https://api.deepseek.com/chat/completions',
        json.dumps(payload, ensure_ascii=False).encode('utf-8'),
        {'Authorization': 'Bearer ' + api_key, 'Content-Type': 'application/json'},
    )
    with urlopen(request, timeout=75) as result:
        return parse_drafts(json.load(result))


def read_json(handler, max_size=16384):
    try:
        size = int(handler.headers.get('Content-Length', 0))
        if not 0 < size <= max_size:
            raise ValueError('invalid body size')
        return json.loads(handler.rfile.read(size))
    except (ValueError, TypeError, json.JSONDecodeError, RecursionError) as error:
        raise ValueError('invalid JSON body') from error


class StudioHandler(BaseHTTPRequestHandler):
    def send_body(self, status, body, content_type='application/json'):
        self.send_response(status)
        self.send_header('Content-Type', content_type + '; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(body)

    def send_json(self, status, payload):
        self.send_body(status, json.dumps(payload, ensure_ascii=False).encode('utf-8'))

    def send_error_json(self, status, code):
        self.send_json(status, {'error': code})

    def local_request(self, require_json=False):
        host = self.headers.get('Host')
        local = {f'{name}:{self.server.server_port}' for name in ('localhost', '127.0.0.1')}
        if host not in local or self.headers.get('Origin') != 'http://' + host:
            return False
        return not require_json or self.headers.get_content_type() == 'application/json'

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == '/api/ai/status':
            with AI_LOCK:
                connected = bool(AI_CONNECTION['api_key'])
                model = AI_CONNECTION['model']
            return self.send_json(200, {
                'connected': connected, 'provider': 'deepseek' if connected else None,
                'model': model if connected else None,
            })
        if path == '/':
            path = '/index.html'
        file = ROOT / path[1:]
        if not PUBLIC.fullmatch(path) or not file.is_file() or file.is_symlink():
            return self.send_error(HTTPStatus.NOT_FOUND)
        self.send_body(200, file.read_bytes(), TYPES[file.suffix])

    do_HEAD = do_GET

    def do_POST(self):
        path = urlsplit(self.path).path
        if path not in ('/api/ai/connect', '/api/ai/disconnect', '/api/generate'):
            return self.send_error(HTTPStatus.NOT_FOUND)
        if not self.local_request(require_json=True):
            return self.send_error_json(HTTPStatus.FORBIDDEN, 'same_origin_required')

        if path == '/api/ai/disconnect':
            with AI_LOCK:
                AI_CONNECTION.update({'provider': None, 'api_key': None, 'model': 'deepseek-flash'})
            return self.send_json(200, {'connected': False})

        if path == '/api/ai/connect':
            try:
                body = read_json(self, max_size=4096)
                provider = body.get('provider')
                api_key = body.get('api_key')
                if (
                    provider != 'deepseek'
                    or not isinstance(api_key, str)
                    or not api_key.strip()
                    or len(api_key) > 256
                    or any(character.isspace() for character in api_key)
                ):
                    raise ValueError('invalid DeepSeek key')
            except (AttributeError, ValueError):
                return self.send_error_json(HTTPStatus.BAD_REQUEST, 'invalid_deepseek_key')

            request = Request(
                'https://api.deepseek.com/models',
                headers={'Authorization': 'Bearer ' + api_key},
            )
            try:
                with urlopen(request, timeout=20) as response:
                    if response.status != 200:
                        return self.send_error_json(HTTPStatus.BAD_GATEWAY, 'deepseek_unavailable')
            except HTTPError as error:
                if error.code in (401, 403):
                    return self.send_error_json(HTTPStatus.UNAUTHORIZED, 'invalid_deepseek_key')
                if error.code == 429:
                    return self.send_error_json(HTTPStatus.TOO_MANY_REQUESTS, 'deepseek_rate_limited')
                return self.send_error_json(HTTPStatus.BAD_GATEWAY, 'deepseek_unavailable')
            except (URLError, OSError):
                return self.send_error_json(HTTPStatus.BAD_GATEWAY, 'deepseek_unavailable')

            with AI_LOCK:
                AI_CONNECTION.update({'provider': 'deepseek', 'api_key': api_key, 'model': 'deepseek-flash'})
            return self.send_json(200, {'connected': True, 'provider': 'deepseek', 'model': 'deepseek-flash'})

        with AI_LOCK:
            api_key = AI_CONNECTION['api_key']
        if not api_key:
            return self.send_error_json(HTTPStatus.SERVICE_UNAVAILABLE, 'ai_not_connected')
        try:
            brief = read_json(self)
            if not valid_brief(brief):
                raise ValueError('invalid campaign brief')
        except ValueError:
            return self.send_error_json(HTTPStatus.BAD_REQUEST, 'invalid_campaign_brief')
        try:
            drafts = generate_deepseek(brief, api_key)
        except HTTPError as error:
            if error.code in (401, 403):
                with AI_LOCK:
                    AI_CONNECTION.update({'provider': None, 'api_key': None, 'model': 'deepseek-flash'})
                return self.send_error_json(HTTPStatus.UNAUTHORIZED, 'invalid_deepseek_key')
            if error.code == 429:
                return self.send_error_json(HTTPStatus.TOO_MANY_REQUESTS, 'deepseek_rate_limited')
            return self.send_error_json(HTTPStatus.BAD_GATEWAY, 'deepseek_error')
        except (URLError, OSError, ValueError, KeyError, TypeError, AttributeError):
            return self.send_error_json(HTTPStatus.BAD_GATEWAY, 'deepseek_error')
        return self.send_json(200, drafts)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=8000)
    args = parser.parse_args()
    with ThreadingHTTPServer(('127.0.0.1', args.port), StudioHandler) as server:
        print(f'Open http://127.0.0.1:{server.server_port}/ads.html', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
