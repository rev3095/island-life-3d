// 메뉴 「세렌디피티 › 모두 가져오기」 — 웹 저장소(island-life-3d)의 리소스를 한 번에 Unity 로 (PLAN 65 ⑦).
//   ① 모델 .glb → 툰 재질 프리팹 (PogeunModelImporter — 재질 이름 = 팔레트 키, glow·window 등 표시)
//   ② UI (PogeunUiImporter — Theme.uss · HUD.uss · HUD.uxml · Strings.csv · 스프라이트)
//   ③ 구운 소리 → AudioClip 설정 + SoundBank (곡 loop) (PogeunSoundImporter)
//   ④ JSON 표 → ScriptableObject (PogeunDataImporter: 아이템 · 행사 · 규칙 …) + 스타일 프리셋 (PogeunStyleImporter)
// 단계 하나가 실패해도 나머지는 한다 — 끝에 단계마다 결과를 한 줄씩 콘솔에.
// 하나씩 돌리려면 「세렌디피티 › 하나씩」. 저장소 폴더는 처음 한 번 고르고 기억한다 (다시 고르기: 「세렌디피티 › 저장소 폴더 다시 고르기」).
//
// 필요 패키지: com.unity.cloud.gltfast (모델) · com.unity.nuget.newtonsoft-json (JSON). 프로젝트는 Unity 6 LTS · URP 템플릿 (p49-unity-study.md 「사용자가 할 것」).
// 자세한 설명: docs/notes/unity-import.md. 아직 Unity 프로젝트가 없어 컴파일 확인은 하지 않았다 (2026-12-10).
#if UNITY_EDITOR
using System;
using System.Collections.Generic;
using Pogeun.UI.EditorTools;
using UnityEditor;
using UnityEngine;

namespace Pogeun.EditorTools
{
    public static class PogeunImportAll
    {
        [MenuItem("세렌디피티/모두 가져오기", priority = 0)]
        public static void ImportAll()
        {
            var repo = PogeunRepo.Root();
            if (repo == null) return;

            var report = new List<string>();
            Step(report, "① 모델", () => $"프리팹 {PogeunModelImporter.Import(repo)}개");
            Step(report, "② UI", () => { PogeunUiImporter.Import(); return "Assets/UI/Generated"; });   // 같은 저장소 폴더 키를 써서 다시 묻지 않는다
            Step(report, "③ 소리", () => $"{PogeunSoundImporter.Import(repo)}개");
            Step(report, "④ 데이터 표", () => $"{PogeunDataImporter.Import(repo)}개");
            Step(report, "④ 스타일 프리셋", () => $"{PogeunStyleImporter.Import(repo)}개");

            AssetDatabase.Refresh();
            Debug.Log("[Pogeun] 모두 가져오기 끝\n" + string.Join("\n", report));
        }

        [MenuItem("세렌디피티/저장소 폴더 다시 고르기", priority = 50)]
        public static void ChooseRepo()
        {
            EditorPrefs.DeleteKey(PogeunRepo.PrefKey);
            var repo = PogeunRepo.Root();
            if (repo != null) Debug.Log($"[Pogeun] 저장소 폴더: {repo}");
        }

        [MenuItem("세렌디피티/하나씩/② UI (테마·HUD·문구)")]
        public static void ImportUi() => PogeunUiImporter.Import();

        /// <summary>단계 하나 — 실패하면 이유를 적고 다음 단계로</summary>
        static void Step(List<string> report, string name, Func<string> run)
        {
            try { report.Add($"  {name}: {run()}"); }
            catch (Exception e)
            {
                report.Add($"  {name}: 실패 — {e.Message}");
                Debug.LogException(e);
            }
            finally { EditorUtility.ClearProgressBar(); }
        }
    }
}
#endif
