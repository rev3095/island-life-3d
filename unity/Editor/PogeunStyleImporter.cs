// 스타일 값 가져오기 (④ 의 하나) — assets/style/presets.json 을 Unity 이름(assets/style/unity-map.json)으로 바꿔 PogeunStylePreset 으로.
// 프리셋마다 하나 (cozy · toon, 집 안 덧씌우기는 그 안 indoor) + 하늘 값 Sky.asset. 대응표: docs/SHADERS.md 「Unity 값 이름 표」.
// 웹 스타일 편집기에서 고르고 "스타일 반영" 뒤 다시 가져오면 따라온다.
// 결과: Assets/Pogeun/Style/<프리셋>.asset
// 아직 Unity 프로젝트가 없어 컴파일 확인은 하지 않았다 (2026-12-10).
#if UNITY_EDITOR
using System.Collections.Generic;
using Newtonsoft.Json.Linq;
using Pogeun.Render;
using UnityEditor;
using UnityEngine;

namespace Pogeun.EditorTools
{
    public static class PogeunStyleImporter
    {
        const string OutDir = PogeunRepo.OutRoot + "/Style";

        [MenuItem("세렌디피티/하나씩/④ 스타일 프리셋 (셰이더 값)")]
        public static void ImportMenu()
        {
            var repo = PogeunRepo.Root();
            if (repo != null) Import(repo);
        }

        /// <summary>돌려주는 값: 만든 프리셋 수 (하늘 포함)</summary>
        public static int Import(string repo)
        {
            var presets = PogeunRepo.Load(repo, "assets/style/presets.json");
            var map = PogeunRepo.Load(repo, "assets/style/unity-map.json");
            if (presets == null || map == null) { Debug.LogWarning("[Pogeun] assets/style/presets.json · unity-map.json 이 있어야 해요"); return 0; }

            var rows = new Dictionary<string, JObject>();
            foreach (var r in (JArray)map["params"]) rows[(string)r["key"]] = (JObject)r;
            var skyRows = new Dictionary<string, JObject>();
            foreach (var r in (JArray)map["sky"]) skyRows[(string)r["key"]] = (JObject)r;

            int version = presets.Value<int?>("version") ?? 0, n = 0;
            foreach (var p in ((JObject)presets["presets"]).Properties())
            {
                var so = PogeunRepo.LoadOrCreate<PogeunStylePreset>($"{OutDir}/{p.Name}.asset");
                so.presetName = p.Name;
                so.label = (string)presets["labels"]?[p.Name] ?? p.Name;
                so.version = version;
                so.values = Values((JObject)p.Value, rows);
                so.indoor = Values(presets["indoor"]?[p.Name] as JObject, rows);
                EditorUtility.SetDirty(so);
                n++;
            }
            if (presets["sky"] is JObject sky)
            {
                var so = PogeunRepo.LoadOrCreate<PogeunStylePreset>($"{OutDir}/Sky.asset");
                so.presetName = "sky"; so.label = "하늘 (프리셋 공통)"; so.version = version;
                so.values = Values(sky, skyRows);
                so.indoor = new List<PogeunStylePreset.Value>();
                EditorUtility.SetDirty(so);
                n++;
            }
            AssetDatabase.SaveAssets();
            Debug.Log($"[Pogeun] 스타일 프리셋 {n}개 (반영 v{version}) → {OutDir} · 쓰기: preset.Apply()");
            return n;
        }

        /// <summary>{ 값 이름: 값 } → Unity 이름이 붙은 값 목록. 표에 없는 이름은 알리고 건너뛴다</summary>
        static List<PogeunStylePreset.Value> Values(JObject src, Dictionary<string, JObject> rows)
        {
            var list = new List<PogeunStylePreset.Value>();
            if (src == null) return list;
            foreach (var p in src.Properties())
            {
                if (!rows.TryGetValue(p.Name, out var r)) { Debug.LogWarning($"[Pogeun] unity-map.json 에 없는 값: {p.Name}"); continue; }
                var v = new PogeunStylePreset.Value
                {
                    key = p.Name, unity = (string)r["unity"], where = (string)r["where"], kind = (string)r["kind"], gate = (string)r["gate"],
                };
                switch (v.kind)
                {
                    case "Color": v.color = PogeunRepo.Hex((string)p.Value); break;
                    case "Toggle": v.number = p.Value.Value<bool>() ? 1f : 0f; break;
                    case "Enum": v.number = EnumIndex((JArray)r["values"], (string)p.Value); break;
                    case "Vector":
                        var a = (JArray)p.Value;
                        v.vector = new Vector4(a.Count > 0 ? (float)a[0] : 0f, a.Count > 1 ? (float)a[1] : 0f, 0f, 0f);
                        break;
                    default: v.number = p.Value.Value<float>(); break;
                }
                list.Add(v);
            }
            return list;
        }

        /// <summary>글 선택지의 차례 (예 outline: off 0 · subtle 1 · ink 2). 없으면 0</summary>
        static int EnumIndex(JArray values, string s)
        {
            for (int i = 0; i < values.Count; i++) if ((string)values[i] == s) return i;
            return 0;
        }
    }
}
#endif
