"""
When each written word of a recorded voice is heard, in seconds of its file. Runs offline on this computer, with the open model faster-whisper: the model is given the
sound AND the words that a check wrote, and only says where each word lies. It writes nothing of its own.
  python tools/words.py web/example/pencil.json        fills in `times` for every recorded voice of one example
  python tools/words.py --list jobs.json out.json      [{"audio": path, "text": words}, ...] -> the same list with `times`
"""
import json, os, sys
import numpy as np
from faster_whisper import WhisperModel
from faster_whisper.audio import decode_audio, pad_or_trim
from faster_whisper.tokenizer import Tokenizer

model = WhisperModel(os.environ.get('WORDS_MODEL', 'medium.en'), device='cpu', compute_type='int8', cpu_threads=4, local_files_only=True)
RATE = 16000

def times(audio, text):
    """One [start, end] for every word of `text`, as split at its spaces."""
    sound = decode_audio(audio, sampling_rate=RATE); features = model.feature_extractor(sound); frames = features.shape[-1]
    tok = Tokenizer(model.hf_tokenizer, model.model.is_multilingual, task='transcribe', language='en')
    encoded = model.encode(pad_or_trim(features, model.feature_extractor.nb_max_frames))
    found = model.find_alignment(tok, [tok.encode(' ' + text.strip())], encoded, min(frames, 3000))[0]
    out, words, at = [], text.split(), 0
    for w in words: # the model splits "802.11n" in several pieces; the page writes it as one
        got = ''; start = end = None
        while at < len(found) and len(got) < len(w):
            piece = found[at]['word'].strip(); start = found[at]['start'] if start is None else start; end = found[at]['end']; got += piece; at += 1
        out.append([round(float(start), 2), round(float(end), 2)])
    assert len(out) == len(words) and all(a <= b for a, b in out), text
    return out

if __name__ == '__main__':
    if sys.argv[1] == '--list':
        jobs = json.load(open(sys.argv[2], encoding='utf-8'))
        for n, j in enumerate(jobs):
            try: j['times'] = times(j['audio'], j['text'])
            except Exception as e: j['failed'] = repr(e)[:200]
            if n % 10 == 9: print(n + 1, 'of', len(jobs), flush=True)
        json.dump(jobs, open(sys.argv[3], 'w', encoding='utf-8'), ensure_ascii=False)
    else:
        path = sys.argv[1]; example = json.load(open(path, encoding='utf-8')); folder = os.path.dirname(path)
        for line in example['lines']:
            for take in [line['take'], *line.get('again', []), *filter(None, [line.get('spread')])]:
                take['times'] = {k: times(os.path.join(folder, take['audio']), take[k]) for k in ('recorded', 'live') if take.get(k)}
        json.dump(example, open(path, 'w', encoding='utf-8'), ensure_ascii=False)
