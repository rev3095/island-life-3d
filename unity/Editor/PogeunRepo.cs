// 세렌디피티 가져오기 공용 도우미 — 웹 저장소(island-life-3d) 폴더 기억 · JSON 읽기 · 바뀐 파일만 복사.
// 저장소 폴더는 UI 가져오기(PogeunUiImporter)와 같은 EditorPrefs 키를 써서 한 번만 고른다.
// 필요: com.unity.nuget.newtonsoft-json. 아직 Unity 프로젝트가 없어 컴파일 확인은 하지 않았다 (2026-12-10).
#if UNITY_EDITOR
using System.IO;
using Newtonsoft.Json.Linq;
using UnityEditor;
using UnityEngine;

namespace Pogeun.EditorTools
{
    public static class PogeunRepo
    {
        /// <summary>PogeunUiImporter 와 같은 키 — 둘 중 어디서 골라도 같이 쓴다</summary>
        public const string PrefKey = "Pogeun.UiRepoPath";

        /// <summary>가져온 파일이 들어갈 Unity 쪽 뿌리 폴더</summary>
        public const string OutRoot = "Assets/Pogeun";

        /// <summary>저장소 폴더. 기억한 곳이 없거나 틀리면 고르는 창을 띄운다. 취소하면 null</summary>
        public static string Root(bool askIfMissing = true)
        {
            var repo = EditorPrefs.GetString(PrefKey, "");
            if (IsRepo(repo)) return repo;
            if (!askIfMissing) return null;
            repo = EditorUtility.OpenFolderPanel("island-life-3d 저장소 폴더 고르기", repo, "");
            if (!IsRepo(repo))
            {
                if (!string.IsNullOrEmpty(repo)) Debug.LogWarning($"[Pogeun] {repo} 에 assets/style/presets.json 이 없어요 — island-life-3d 폴더를 골라 주세요");
                return null;
            }
            EditorPrefs.SetString(PrefKey, repo);
            return repo;
        }

        static bool IsRepo(string dir) => !string.IsNullOrEmpty(dir) && File.Exists(Path.Combine(dir, "assets/style/presets.json"));

        /// <summary>저장소 안 경로(예 "assets/data/items.json")를 절대 경로로</summary>
        public static string PathOf(string repo, string rel) => Path.Combine(repo, rel.Replace('/', Path.DirectorySeparatorChar));

        /// <summary>JSON 객체 읽기. 파일이 없으면 null (웹 JSON 의 "//" 설명 칸·섞인 모양도 Newtonsoft 는 읽는다)</summary>
        public static JObject Load(string repo, string rel)
        {
            var p = PathOf(repo, rel);
            return File.Exists(p) ? JObject.Parse(File.ReadAllText(p)) : null;
        }

        /// <summary>파일을 Unity 프로젝트로 복사. 크기·수정 시각이 같으면 건너뛴다. 복사했으면 true</summary>
        public static bool CopyIfChanged(string src, string dstAssetPath)
        {
            var dst = Path.GetFullPath(dstAssetPath);
            Directory.CreateDirectory(Path.GetDirectoryName(dst));
            if (File.Exists(dst))
            {
                var a = new FileInfo(src); var b = new FileInfo(dst);
                if (a.Length == b.Length && a.LastWriteTimeUtc <= b.LastWriteTimeUtc) return false;
            }
            File.Copy(src, dst, true);
            return true;
        }

        /// <summary>Assets/… 폴더를 AssetDatabase 로 만든다 (중간 폴더까지)</summary>
        public static void EnsureFolder(string assetPath)
        {
            assetPath = assetPath.TrimEnd('/');
            if (AssetDatabase.IsValidFolder(assetPath)) return;
            var parent = Path.GetDirectoryName(assetPath).Replace('\\', '/');
            EnsureFolder(parent);
            AssetDatabase.CreateFolder(parent, Path.GetFileName(assetPath));
        }

        /// <summary>ScriptableObject 를 그 경로에 만들거나, 있으면 그것을 돌려준다 (GUID 가 그대로라 참조가 안 끊긴다)</summary>
        public static T LoadOrCreate<T>(string assetPath) where T : ScriptableObject
        {
            var so = AssetDatabase.LoadAssetAtPath<T>(assetPath);
            if (so != null) return so;
            EnsureFolder(Path.GetDirectoryName(assetPath).Replace('\\', '/'));
            so = ScriptableObject.CreateInstance<T>();
            AssetDatabase.CreateAsset(so, assetPath);
            return so;
        }

        /// <summary>"#RRGGBB" → Color (sRGB 값 그대로). 틀리면 흰색</summary>
        public static Color Hex(string hex) => ColorUtility.TryParseHtmlString(hex ?? "", out var c) ? c : Color.white;
    }
}
#endif
