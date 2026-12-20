// 셰이더 값 프리셋 (assets/style/presets.json 의 cozy · toon + 집 안 덧씌우기 · 하늘 값) — 이름은 Unity 이름 (assets/style/unity-map.json).
// 가져오기: unity/Editor/PogeunStyleImporter.cs. 사람이 읽는 대응표: docs/SHADERS.md 「Unity 값 이름 표」.
// Apply() 는 재질·외곽선·하늘 값을 전역 셰이더 값(Shader.SetGlobal*)으로 넣는다 — 웹 src/render/index.js apply() 와 같은 일.
// 화면 효과(where = post)는 Volume·Renderer Feature 쪽 스크립트가 values 에서 읽는다 (아직 없음).
// 아직 Unity 프로젝트가 없어 컴파일 확인은 하지 않았다 (2026-12-10).
using System;
using System.Collections.Generic;
using UnityEngine;

namespace Pogeun.Render
{
    [CreateAssetMenu(menuName = "세렌디피티/스타일 프리셋", fileName = "StylePreset")]
    public class PogeunStylePreset : ScriptableObject
    {
        [Serializable]
        public class Value
        {
            [Tooltip("presets.json 값 이름 (bands · shadeTint …)")] public string key;
            [Tooltip("Unity 이름 (_ShadeBands · Bloom.intensity …)")] public string unity;
            [Tooltip("material · outline · post · sky")] public string where;
            [Tooltip("Float · Int · Color · Enum · Toggle · Vector")] public string kind;
            [Tooltip("사양에서 끌 때 쓰는 이름 (quality fx) — 비면 늘 켬")] public string gate;
            public float number;
            public Color color = Color.white;
            public Vector4 vector;
        }

        [Tooltip("프리셋 이름 (cozy · toon · sky)")] public string presetName;
        [Tooltip("화면 이름 (편집기용 긴 이름)")] public string label;
        [Tooltip("presets.json version (스타일 반영 버전)")] public int version;
        public List<Value> values = new();
        [Tooltip("집 안(scene:indoor)에서 위에 얹는 값")] public List<Value> indoor = new();

        /// <summary>전역 셰이더 값으로 넣기. indoor = 집 안 덧씌우기도 얹기. gateOff = 이 사양에서 끈 효과 이름 (예 "ao", "rim")</summary>
        public void Apply(bool indoorOn = false, ICollection<string> gateOff = null)
        {
            var list = new Dictionary<string, Value>();
            foreach (var v in values) list[v.key] = v;
            if (indoorOn) foreach (var v in indoor) list[v.key] = v;
            foreach (var v in list.Values)
            {
                if (v.where == "post" || !v.unity.StartsWith("_")) continue;
                float off = gateOff != null && !string.IsNullOrEmpty(v.gate) && gateOff.Contains(v.gate) ? 0f : 1f;
                switch (v.kind)
                {
                    case "Color": Shader.SetGlobalColor(v.unity, v.color); break;
                    case "Vector": Shader.SetGlobalVector(v.unity, v.vector); break;
                    default: Shader.SetGlobalFloat(v.unity, v.number * off); break;
                }
            }
        }

        public Value Find(string key) => values.Find(v => v.key == key);
    }
}
