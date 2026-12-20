// ③ 구운 소리 가져오기 — assets/sound/baked.json 매니페스트대로 파일을 복사하고 AudioClip 설정 + 소리 묶음(PogeunSoundBank)을 만든다.
//
// 약속 (docs/notes/sound-split.md · resource-map.md):
//   · 칸 = { file, seconds, gain, hash, custom? }. 곡(songs)은 파일 전체가 한 주기로 되풀이 → loop = true, 효과음(sfx)은 한 번.
//   · WAV 원본이 있으면(node tools/bake-sound.mjs --wav → assets/sound/baked/wav/, 커밋 안 함) 그것을, 없으면 OGG 를 가져온다.
//   · hash 는 구울 때의 데이터 해시. Unity 에선 합성하지 않으므로, 가져오기 전에 저장소에서 `node tools/bake-sound.mjs --check` 로 옛 파일이 없는지 본다.
// 결과: Assets/Pogeun/Sound/<파일> + Assets/Pogeun/Sound/SoundBank.asset
// 아직 Unity 프로젝트가 없어 컴파일 확인은 하지 않았다 (2026-12-10).
#if UNITY_EDITOR
using System.IO;
using Newtonsoft.Json.Linq;
using Pogeun.Audio;
using UnityEditor;
using UnityEngine;

namespace Pogeun.EditorTools
{
    public static class PogeunSoundImporter
    {
        const string OutDir = PogeunRepo.OutRoot + "/Sound";

        [MenuItem("세렌디피티/하나씩/③ 소리 (구운 곡·효과음)")]
        public static void ImportMenu()
        {
            var repo = PogeunRepo.Root();
            if (repo != null) Import(repo);
        }

        /// <summary>돌려주는 값: 묶음에 넣은 칸 수</summary>
        public static int Import(string repo)
        {
            var manifest = PogeunRepo.Load(repo, "assets/sound/baked.json");
            if (manifest == null) { Debug.LogWarning("[Pogeun] assets/sound/baked.json 이 없어요 — 저장소에서 node tools/bake-sound.mjs 로 먼저 굽기"); return 0; }

            var bank = PogeunRepo.LoadOrCreate<PogeunSoundBank>($"{OutDir}/SoundBank.asset");
            bank.entries.Clear();
            int wavs = 0;
            foreach (var (group, bus, loop) in new[] { ("songs", "bgm", true), ("sfx", "sfx", false) })
            {
                if (manifest[group] is not JObject list) continue;
                foreach (var p in list.Properties())
                {
                    var e = (JObject)p.Value;
                    var rel = (string)e["file"];
                    if (string.IsNullOrEmpty(rel)) continue;
                    // WAV 원본이 있으면 그것 (음질 그대로, Unity 가 Vorbis 로 다시 누른다)
                    var wav = PogeunRepo.PathOf(repo, $"assets/sound/baked/wav/{Path.GetFileNameWithoutExtension(rel)}.wav");
                    var src = File.Exists(wav) ? wav : PogeunRepo.PathOf(repo, rel);
                    if (!File.Exists(src)) { Debug.LogWarning($"[Pogeun] 소리 파일이 없어요: {rel}"); continue; }
                    if (src == wav) wavs++;
                    var dst = $"{OutDir}/{group}/{Path.GetFileName(src)}";
                    if (PogeunRepo.CopyIfChanged(src, dst)) AssetDatabase.ImportAsset(dst);
                    Configure(dst, loop);
                    bank.entries.Add(new PogeunSoundBank.Entry
                    {
                        id = p.Name, bus = bus, loop = loop,
                        clip = AssetDatabase.LoadAssetAtPath<AudioClip>(dst),
                        seconds = e.Value<float?>("seconds") ?? 0f,
                        gain = e.Value<float?>("gain") ?? 1f,
                        custom = e.Value<bool?>("custom") ?? false,
                        hash = (string)e["hash"],
                    });
                }
            }
            EditorUtility.SetDirty(bank);
            AssetDatabase.SaveAssets();
            Debug.Log($"[Pogeun] 소리 {bank.entries.Count}개 (WAV 원본 {wavs}) → {OutDir}/SoundBank.asset · 곡은 loop — 틀 때 PogeunSoundBank.Setup(source, bus, id)");
            return bank.entries.Count;
        }

        /// <summary>곡: 길어서 흘려 읽기(Streaming), 효과음: 짧아서 미리 풀어 두기(DecompressOnLoad)</summary>
        static void Configure(string assetPath, bool song)
        {
            if (AssetImporter.GetAtPath(assetPath) is not AudioImporter imp) return;
            var s = imp.defaultSampleSettings;
            s.loadType = song ? AudioClipLoadType.Streaming : AudioClipLoadType.DecompressOnLoad;
            s.compressionFormat = AudioCompressionFormat.Vorbis;
            s.quality = song ? 0.6f : 0.8f;
            s.preloadAudioData = !song;
            imp.defaultSampleSettings = s;
            imp.loadInBackground = song;
            imp.forceToMono = false;
            imp.SaveAndReimport();
        }
    }
}
#endif
