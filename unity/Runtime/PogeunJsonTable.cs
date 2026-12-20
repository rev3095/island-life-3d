// 웹 저장소의 JSON 표 하나를 그대로 담는 ScriptableObject (rules · 섬 지도 · 밤 · 일지 …).
// 가져오기(unity/Editor/PogeunDataImporter.cs)가 만들고, 게임 코드는 Root 로 읽는다 — 웹 편집기에서 고치고 "요소 반영" 뒤 다시 가져오면 따라온다.
// 모양이 자주 바뀌는 표는 이렇게 통째로 두고, 많이 쓰는 표(아이템·행사)만 PogeunItemTable·PogeunEventTable 처럼 칸을 뽑는다.
// 필요: com.unity.nuget.newtonsoft-json. 아직 Unity 프로젝트가 없어 컴파일 확인은 하지 않았다 (2026-12-10).
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace Pogeun.Data
{
    [CreateAssetMenu(menuName = "세렌디피티/JSON 표", fileName = "JsonTable")]
    public class PogeunJsonTable : ScriptableObject
    {
        [Tooltip("저장소 안 원본 경로 (예 assets/data/rules.json)")] public string source;
        [Tooltip("원본의 version 칸 — 반영할 때마다 +1")] public int version;
        [Tooltip("원본의 about/note 설명")] [TextArea] public string about;
        [SerializeField] [TextArea(3, 20)] string json = "{}";

        JObject root;

        /// <summary>표 전체 (처음 부를 때 한 번 푼다)</summary>
        public JObject Root => root ??= JObject.Parse(string.IsNullOrEmpty(json) ? "{}" : json);

        /// <summary>점으로 이은 경로로 값 하나 (예 "shop.open" → 8). 없으면 기본값</summary>
        public T Get<T>(string path, T fallback = default)
        {
            var t = Root.SelectToken(path);
            return t == null ? fallback : t.ToObject<T>();
        }

        /// <summary>가져오기 도구만 쓴다</summary>
        public void SetJson(string source, string text)
        {
            this.source = source;
            json = text;
            root = null;
            version = Root.Value<int?>("version") ?? 0;
            about = Root.Value<string>("about") ?? Root.Value<string>("note") ?? "";
        }
    }
}
