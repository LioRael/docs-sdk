"""Run isolated Codex jobs, score actual downstream publications and retain evidence."""

import argparse
import json
import os
import re
import shutil
import signal
import subprocess
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path

from costs import summarize
from product_docs import TASKS as PRODUCT_TASKS
from tasks import DEFAULT_TASKS, DX_TASKS, SDK_TASKS, FRAMEWORK_TASKS, TASKS, WORKFLOW_TASKS, grade, prepare, snapshots

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
ARGS = argparse.ArgumentParser()
ARGS.add_argument("--runtime", required=True, type=Path)
ARGS.add_argument("--out", required=True, type=Path)
ARGS.add_argument("--tasks", nargs="+", choices=TASKS, default=DEFAULT_TASKS)
ARGS.add_argument("--arms", nargs="+", choices=["A", "B", "C", "D", "E"], default=["A", "B", "C"])
ARGS.add_argument("--setup-only", action="store_true", help="Verify offline inputs without running Codex or grading")
ARGS.add_argument("--docs", type=Path, default=ROOT / "apps/web/content/pages")
ARGS.add_argument("--skill", type=Path, default=ROOT / "skills")
ARGS.add_argument("--legacy-skill", type=Path)
ARGS.add_argument("--skill-mode", choices=["discover", "explicit", "auto"], default="discover")
ARGS.add_argument("--model", default="gpt-6.2-sol")
ARGS.add_argument("--jobs", type=int, default=3)
ARGS.add_argument("--seconds", type=int, default=300)
args = ARGS.parse_args()
args.out = args.out.resolve()
args.runtime = args.runtime.resolve()
if "D" in args.arms and not args.legacy_skill:
    ARGS.error("--legacy-skill is required for arm D")


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def save(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")


def setup_modules(root, runtime, arm, old, skill):
    modules = root / "node_modules"
    modules.mkdir()
    for dependency in runtime.iterdir():
        if dependency.name not in {"@docs-sdk-dev", ".bin", ".package-lock.json"}:
            (modules / dependency.name).symlink_to(dependency)
    scope = modules / "@docs-sdk-dev"
    scope.mkdir()
    for package in (runtime / scope.name).iterdir():
        if skill not in {"docs-site", "product-docs"} and package.name in {"cli", "site", "create-docs-sdk"}:
            continue
        dest = scope / package.name
        if arm == "A" or (package.name == "cli" and arm != "E"):
            shutil.copytree(
                package, dest, ignore=shutil.ignore_patterns("docs", "skills", "llms.txt", "README.md")
            )
        else:
            dest.symlink_to(package)
        if package.name == "cli" and arm in ("B", "C", "D"):
            docs = package / "docs" if old else args.docs
            if docs.exists():
                shutil.copytree(docs, root / ".reference/docs")
    if arm in ("C", "D", "E"):
        source = args.legacy_skill if arm == "D" else args.skill / skill
        if arm in ("C", "E") and (args.skill / "SKILL.md").is_file():
            source = args.skill
        label = "docs-sdk" if arm == "D" else skill
        shutil.copytree(source, root / ".agents/skills" / label)
    bins = modules / ".bin"
    bins.mkdir()
    for binary in (runtime / ".bin").iterdir():
        if binary.name not in {"docs", "docs-site"}:
            (bins / binary.name).symlink_to(binary)
            continue
        if skill not in {"docs-site", "product-docs"}:
            continue
        wrapper = bins / binary.name
        wrapper.write_text(
            "#!/usr/bin/env python3\nimport json, os, subprocess, sys\n"
            + f"status = subprocess.run([{str(binary)!r}, *sys.argv[1:]]).returncode\n"
            + 'if sys.argv[1:2] == ["build"] and not set(sys.argv[2:]).intersection({"--help", "-h"}):\n    with open(os.environ["BUILD_EVENTS"],"a") as f: print(json.dumps({"args":sys.argv[1:],"status":status}),file=f)\nsys.exit(status)\n'
        )
        wrapper.chmod(0o755)
    return bins


def verify_setup(root, skill, arm):
    scope = root / "node_modules/@docs-sdk-dev"
    site = scope / "site"
    cli = scope / "cli"
    label = "docs-sdk" if arm == "D" else skill
    skill_file = root / ".agents/skills" / label / "SKILL.md"
    index = site / "docs/index.md"
    snapshot = root / ".reference/docs"
    if arm in ("C", "D", "E") and not skill_file.is_file():
        raise ValueError(f"Missing {label} Skill")
    if arm == "E" and snapshot.exists():
        raise ValueError("Arm E must not include a documentation snapshot")
    if index.is_file():
        version = json.loads((site / "package.json").read_text())["version"]
        if f"(@docs-sdk-dev/site {version})" not in index.read_text():
            raise ValueError("Site manual version differs from the installed package")
    if skill in {"docs-site", "product-docs"}:
        subprocess.run(
            ["node", "--input-type=module", "-e", "await import('@docs-sdk-dev/cli')"],
            cwd=root, check=True, timeout=30,
        )
        subprocess.run([root / "node_modules/.bin/docs", "--help"], cwd=root, check=True,
                       stdout=subprocess.DEVNULL, timeout=30)
    elif cli.exists() or site.exists():
        raise ValueError("Reader and framework jobs must be CLI-free")
    return {
        "packages": {
            package.name: json.loads((package / "package.json").read_text())["version"]
            for package in sorted(scope.iterdir())
        },
        "siteIndex": digest(index) if index.is_file() else None,
        "skill": digest(skill_file) if skill_file.is_file() else None,
        "referenceSnapshot": snapshot.exists(),
    }


def run_case(case):
    task, arm = case
    case_dir = args.out / (task + "-" + arm)
    case_dir.mkdir(parents=True)
    root = Path(tempfile.mkdtemp(prefix="docs-sdk-consumer-")).resolve()
    old = task in {"old-version", "product-old-version"}
    modules = args.runtime / ("old" if old else "current") / "node_modules"
    if task in PRODUCT_TASKS:
        skill = "product-docs"
    else:
        skill = "docs-sdk" if task in SDK_TASKS else "docs-framework" if task in FRAMEWORK_TASKS else "docs-site"
    bins = setup_modules(root, modules, arm, old, skill)
    prepare(root, task, args.runtime)
    if args.setup_only:
        try:
            save(case_dir / "setup.json", verify_setup(root, skill, arm))
            print(task, arm, "setup verified", flush=True)
            return {"arm": arm}
        finally:
            shutil.rmtree(root)
    initial = snapshots(root)
    events_path = root / ".build-events"
    env = {
        **os.environ,
        "PATH": str(bins) + ":" + os.environ["PATH"],
        "BUILD_EVENTS": str(events_path),
        "NEXT_TELEMETRY_DISABLED": "1",
    }
    verification = (
        "Verify the requested output directly. "
        if task in {"reader-only", "react-render-only", "copy-edit", "section-lookup"}
        else "Run the build and report the outcome. "
    )
    intro = (
        "Work only in the current consumer directory. The matching npm dependencies and binaries are preinstalled offline. "
        "Use the local binaries (for example ./node_modules/.bin/docs) and package manager scripts. "
        "Do not use the network, read outside this project, or load global agent skills. "
        "Public package declarations, package metadata, CLI help and build diagnostics are available. "
        "Do not inspect package implementation or framework source. " + verification
    )
    manual = (
        "Official guides ship in the installed product package's docs/ directory when available."
        if arm == "E" or skill not in {"docs-site", "product-docs"}
        else "An offline snapshot of the official guides, when supplied, is under .reference/docs."
    )
    guidance = "No official guides or Skill are supplied." if arm == "A" else manual
    if arm in ("C", "D", "E"):
        if args.skill_mode == "explicit" or (task in PRODUCT_TASKS and arm in ("C", "E") and args.skill_mode == "discover"):
            skill = "docs-sdk" if arm == "D" else skill
            guidance += f" Read and apply .agents/skills/{skill}/SKILL.md before starting."
        elif args.skill_mode == "discover":
            guidance += " Use the official Skill discoverable under the project .agents/skills directory."
    prompt = intro + guidance + "\n\n" + TASKS[task]
    (case_dir / "prompt.txt").write_text(prompt)
    cmd = [
        "codex",
        "exec",
        "--ignore-user-config",
        "--ephemeral",
        "--skip-git-repo-check",
        "-s",
        "workspace-write",
        "-m",
        args.model,
        "-c",
        'model_reasoning_effort="low"',
        "-c",
        'shell_environment_policy.inherit="all"',
        "--json",
        "-C",
        str(root),
        "-",
    ]
    start = time.monotonic()
    with (
        (case_dir / "events.jsonl").open("w") as log,
        (case_dir / "stderr.log").open("w") as err,
    ):
        with subprocess.Popen(
            cmd,
            stdin=subprocess.PIPE,
            env=env,
            text=True,
            stdout=log,
            stderr=err,
            start_new_session=True,
        ) as process:
            try:
                process.communicate(input=prompt, timeout=args.seconds)
                code = process.returncode
            except subprocess.TimeoutExpired:
                # The agent may have left a CLI build writing to the scratch workspace.
                try:
                    os.killpg(process.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                process.wait()
                code = None
    elapsed = round(time.monotonic() - start, 2)
    builds = (
        [json.loads(line) for line in events_path.read_text().splitlines()]
        if events_path.exists()
        else []
    )
    final = {k: v for k, v in snapshots(root).items() if k != ".build-events"}
    changed = {k: v for k, v in final.items() if initial.get(k) != v}
    removed = sorted(initial.keys() - final.keys())
    save(case_dir / "changes.json", {"files": changed, "removed": removed})

    def run(command):
        result = subprocess.run(
            command,
            cwd=root,
            env=env,
            capture_output=True,
            text=True,
            timeout=120,
            check=False,
        )
        with (case_dir / "grader.jsonl").open("a") as f:
            print(
                json.dumps(
                    {
                        "command": command,
                        "exit": result.returncode,
                        "stdout": result.stdout[-3000:],
                        "stderr": result.stderr[-3000:],
                    }
                ),
                file=f,
            )
        return result

    try:
        checks = grade(root, task, run, initial)
    except (ValueError, OSError, subprocess.TimeoutExpired) as exc:
        checks = {"grader error": str(exc)}
    events = [
        json.loads(line)
        for line in (case_dir / "events.jsonl").read_text().splitlines()
        if line.startswith("{")
    ]
    usage = next((e.get("usage") for e in reversed(events) if e.get("type") == "turn.completed"), None)
    commands = [
        e["item"] for e in events if e.get("type") == "item.completed"
        and e.get("item", {}).get("type") == "command_execution"
    ]
    simple = task in [
        "product-small",
        "product-repair",
        "product-old-version",
        "new-site",
        "existing-host",
        "markdown",
        "editions",
        "repair",
        "old-version",
        "theme",
    ]
    extra = (
        sorted(
            {
                name
                for path, src in changed.items()
                if path.endswith((".js", ".ts", ".tsx", ".mjs"))
                for name in re.findall(
                    r"\b(defineTemplate|defineCollection|defineExtension|defineSource)\s*\(",
                    src,
                )
            }
        )
        if simple
        else []
    )
    # Resolve every surviving SDK import from the actual consumer project. Command/API
    # mistakes in discarded attempts and unsupported config keys require trace review.
    imports = {
        (entry, symbol.strip().split(" as ")[0].strip())
        for path, src in changed.items()
        if path.endswith((".ts", ".tsx", ".mjs", ".js"))
        for names, entry in re.findall(
            r'import\s*\{([^{}]+)\}\s*from\s*["\'](@docs-sdk-dev/[^"\']+)["\']', src
        )
        for symbol in names.split(",")
        if symbol.strip() and not symbol.strip().startswith("type ")
    }
    api = []
    for entry, symbol in sorted(imports):
        test = run(
            [
                "node",
                "--input-type=module",
                "-e",
                "const m=await import(process.argv[1]);process.exit(Object.hasOwn(m,process.argv[2])?0:1)",
                entry,
                symbol,
            ]
        )
        api.append({"entry": entry, "symbol": symbol, "valid": test.returncode == 0})
    outcome = {
        "task": task,
        "arm": arm,
        "productSkill": skill,
        "skillReadEvidence": arm in ("C", "D", "E") and any(
            ("/skills/" + ("docs-sdk" if arm == "D" else skill)) in json.dumps(event)
            for event in events if event.get("item", {}).get("type") == "command_execution"
        ),
        "model": args.model,
        "effort": "low",
        "seconds": elapsed,
        "budgetSeconds": args.seconds,
        "agentExit": code,
        "usage": usage,
        "commands": len(commands),
        "failedCommands": sum(item.get("exit_code") not in (None, 0) for item in commands),
        "observedCommands": sum(
            event.get("type") == "item.completed"
            and event.get("item", {}).get("type") == "command_execution"
            for event in events
        ),
        "firstBuild": builds[0]["status"] == 0 if builds else None,
        "buildAttempts": builds,
        "checks": checks,
        "complete": code == 0 and all(x is True for x in checks.values()),
        "sdkImports": api,
        "extraAbstractions": extra,
        "changedFiles": sorted(changed),
        "removed": removed,
    }
    if task in DX_TASKS or task in WORKFLOW_TASKS:
        outcome["dx"] = {
            "changedFiles": len(changed) + len(removed),
            "globalConfigurationFiles": len(
                [
                    path
                    for path in final
                    if path.startswith(("docs.config.", "content/project."))
                ]
            ),
            "firstBuildAndGradePassed": outcome["complete"]
            and outcome["firstBuild"] is True,
        }
    save(case_dir / "result.json", outcome)
    print(task, arm, "pass" if outcome["complete"] else "fail", elapsed, flush=True)
    shutil.rmtree(root)
    return outcome


args.out.mkdir(parents=True, exist_ok=True)
save(
    args.out / "environment.json",
    {
        "node": subprocess.check_output(["node", "--version"], text=True).strip(),
        "skillMode": args.skill_mode,
        "budgetSeconds": args.seconds,
        "jobs": args.jobs,
        "setupOnly": args.setup_only,
        "codex": None if args.setup_only else subprocess.check_output(["codex", "--version"], text=True).strip(),
        "model": None if args.setup_only else args.model,
        "docs": {
            str(p.relative_to(args.docs)): digest(p) for p in args.docs.rglob("*.md")
        } if set(args.arms).intersection({"B", "C", "D"}) else None,
        "skill": {
            str(p.relative_to(args.skill)): digest(p) for p in args.skill.rglob("*.md")
        },
        "legacySkill": {
            str(p.relative_to(args.legacy_skill)): digest(p)
            for p in args.legacy_skill.rglob("*.md")
        } if args.legacy_skill else None,
        "packages": {p.name: digest(p) for p in (args.runtime / "packs").glob("*.tgz")},
    },
)
with ThreadPoolExecutor(max_workers=args.jobs) as workers:
    outcomes = list(
        workers.map(run_case, [(task, arm) for task in args.tasks for arm in args.arms])
    )
save(args.out / "costs.json", summarize(outcomes))
for arm in args.arms:
    measured = [
        result for result in outcomes if result["arm"] == arm and "dx" in result
    ]
    if measured:
        recovery = [
            result for result in measured if result["task"] == "recover-extension"
        ]
        authoring = [
            result for result in measured if result["task"] != "recover-extension"
        ]
        observed = [result for result in authoring if result["firstBuild"] is not None]
        first_passes = sum(
            result["dx"]["firstBuildAndGradePassed"] for result in observed
        )
        save(
            args.out / f"content-dx-{arm}.json",
            {
                "submitted": len(authoring),
                "observedFirstBuilds": len(observed),
                "firstBuildAndGradePasses": first_passes,
                "firstBuildAndGradeRate": first_passes / len(observed)
                if observed
                else None,
                **(
                    {
                        "recovery": {
                            "submitted": len(recovery),
                            "passed": sum(result["complete"] for result in recovery),
                            "buildAttempts": [
                                len(result["buildAttempts"]) for result in recovery
                            ],
                        }
                    }
                    if recovery
                    else {}
                ),
            },
        )
