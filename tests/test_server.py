import io
import json
import unittest
from unittest.mock import patch

import server


def model_reply(drafts, reason='stop'):
    return {'choices': [{
        'finish_reason': reason,
        'message': {'content': json.dumps(drafts)},
    }]}


class EditorialDraftsTest(unittest.TestCase):
    def setUp(self):
        self.brief = {
            'name': 'PaperCrane meeting assistant',
            'audience': 'Design leads',
            'benefits': 'Turn scattered scribbles into clear deadlines for the print shop.',
            'offer': 'Try our offer with code PRESS42',
            'language': 'en-us', 'experience': 'first_person',
            'angle': 'problem', 'tone': 'friendly',
        }
        self.drafts = {
            'note': {'title': 'Where is the cable?', 'body': 'I’d look for the last volunteer.'},
            'blog': {'title': 'What’s due on Friday?', 'body': 'My proof is ready. Who signs off?'},
            'video': {'title': self.brief['name'], 'body': self.brief['offer']},
            'listing': {'title': self.brief['name'], 'body': self.brief['benefits']},
        }

    def generate(self):
        reply = io.BytesIO(json.dumps(model_reply(self.drafts)).encode())
        with patch.object(server, 'urlopen', return_value=reply) as send:
            result = server.generate_deepseek(self.brief, 'test-key')
        send.assert_called_once()
        messages = json.loads(send.call_args.args[0].data)['messages']
        self.assertEqual(json.loads(messages[1]['content']), self.brief)
        return messages[0]['content'], result

    def test_request_separates_instructions_from_context(self):
        prompt, result = self.generate()
        self.assertEqual(result, self.drafts)
        for field in ('name', 'audience', 'benefits', 'offer'):
            self.assertNotIn(self.brief[field], prompt)
        for instruction in ('personal experience', 'before-and-after', '320–450 words',
                            'three descriptive ## subheads', 'Never quote', 'Omit the product'):
            self.assertIn(instruction, prompt)
        for key in server.FORMATS:
            self.assertIn('"' + key + '"', prompt)

    def test_rejects_english_echoes_in_both_titles_and_bodies(self):
        for value in ('papercrane meeting assistant', 'PaperCrane', 'DESIGN—leads',
                      'scattered scribbles, into clear deadlines', 'ＰＲＥＳＳ４２',
                      'https://example.org', 'office@example.org'):
            for key in ('note', 'blog'):
                for field in ('title', 'body'):
                    with self.subTest(value=value, key=key, field=field):
                        old = self.drafts[key][field]
                        self.drafts[key][field] = old + ' ' + value
                        with self.assertRaisesRegex(server.DraftQualityError, 'brief_echo'):
                            self.generate()
                        self.drafts[key][field] = old

    def test_chinese_partial_copy_and_pronoun(self):
        self.brief.update(language='zh-cn', benefits='帮你自动记录每次讨论中的重要决定和每项任务的截止日期。')
        self.drafts['note']['body'] = '我会问清楚谁带转接线。'
        self.drafts['blog']['body'] = '假设我周五要交样张。'
        prompt, _ = self.generate()
        self.assertIn('550–800 Chinese characters', prompt)
        self.drafts['blog']['body'] += '每次讨论中的，重要决定。'
        with self.assertRaisesRegex(server.DraftQualityError, 'brief_echo'):
            self.generate()
        self.drafts['blog']['body'] = '我们周五要交样张。'
        with self.assertRaisesRegex(server.DraftQualityError, 'missing_voice'):
            self.generate()

    def test_first_person_is_required_in_each_body_only_in_personal_mode(self):
        for key in ('note', 'blog'):
            with self.subTest(key=key):
                old = self.drafts[key]['body']
                self.drafts[key]['body'] = 'A reader asks, “When should I check the deadline?”'
                with self.assertRaisesRegex(server.DraftQualityError, 'missing_voice'):
                    self.generate()
                self.drafts[key]['body'] = old
        self.brief.update(experience='brand_voice', tone='direct', angle='example', offer='')
        for key in ('note', 'blog'):
            self.drafts[key]['body'] = 'You can check the proof.'
        prompt, _ = self.generate()
        self.assertIn('second person', prompt)
        self.assertIn('short sentences', prompt)
        self.assertIn('Open mid-task', prompt)
        self.drafts['note']['body'] = self.brief['audience']
        with self.assertRaisesRegex(server.DraftQualityError, 'brief_echo'):
            self.generate()

    def test_incomplete_campaign_is_rejected(self):
        with self.assertRaises(ValueError):
            server.parse_drafts(model_reply(self.drafts, 'length'))
        del self.drafts['blog']
        with self.assertRaises(ValueError):
            server.parse_drafts(model_reply(self.drafts))


if __name__ == '__main__':
    unittest.main()
