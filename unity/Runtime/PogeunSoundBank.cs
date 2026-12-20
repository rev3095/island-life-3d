// 구운 소리 목록 (assets/sound/baked.json) 을 담는 ScriptableObject. 가져오기: unity/Editor/PogeunSoundImporter.cs.
// 웹 게임과 같은 약속: 곡은 파일 전체가 한 주기로 되풀이(loop) · 효과음은 한 번 · gain 은 AudioSource.volume · 버스 bgm/sfx 는 AudioMixer 그룹.
// AudioClip 자체에는 되풀이 표시가 없어서(Unity 는 AudioSource.loop) 여기 loop 칸에 둔다 — 틀어 주는 쪽이 source.loop = entry.loop.
// 아직 Unity 프로젝트가 없어 컴파일 확인은 하지 않았다 (2026-12-10).
using System;
using System.Collections.Generic;
using UnityEngine;

namespace Pogeun.Audio
{
    [CreateAssetMenu(menuName = "세렌디피티/소리 묶음", fileName = "SoundBank")]
    public class PogeunSoundBank : ScriptableObject
    {
        [Serializable]
        public class Entry
        {
            [Tooltip("곡 id 또는 효과음 이름 (assets/sound/index.json · sfx.json 과 같은 이름)")] public string id;
            [Tooltip("bgm (곡) · sfx (효과음)")] public string bus;
            public AudioClip clip;
            [Tooltip("곡 = 되풀이")] public bool loop;
            [Tooltip("한 주기 길이 (초) — 매니페스트 seconds")] public float seconds;
            [Tooltip("소리 크기 배율 → AudioSource.volume")] public float gain = 1f;
            [Tooltip("사람이 바꿔 끼운 파일 (데이터와 상관없이 이 파일)")] public bool custom;
            [Tooltip("구울 때의 데이터 해시 — 웹 데이터가 바뀌었는데 다시 굽지 않았으면 옛 소리다 (node tools/bake-sound.mjs --check)")] public string hash;
        }

        public List<Entry> entries = new();

        public Entry Find(string bus, string id) => entries.Find(e => e.bus == bus && e.id == id);

        /// <summary>AudioSource 에 한 칸 걸기 (clip · loop · volume)</summary>
        public bool Setup(AudioSource src, string bus, string id)
        {
            var e = Find(bus, id);
            if (e?.clip == null) return false;
            src.clip = e.clip; src.loop = e.loop; src.volume = e.gain;
            return true;
        }
    }
}
