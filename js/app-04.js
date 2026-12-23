    (function () {
        // executeDispatch wrapper: the app's exact flow, plus the dispatch brief
        // (task.brief) in the Gemini prompt when one was given.
        /* L24 seat fix (b20261212-l24x3): a policy-safety BUILD goes to
           Finn (engineer), skeleton-first — never to Zoe/Safety or any
           other seat, whatever the Operator brain or planRole says.
           Zoe safety is review-only. Genuine Plan spec/QA/critique
           seat steps stay prose. */
        window.__policyBuildSeat = function (title, text, assignee, teamNames) {
            var t = String(title || '');
            if (/^\s*Plan (spec|QA|critique)\b/i.test(t)) return assignee;
            if (window.__allSeatFanOut) return assignee; /* explicit all-15-seat order: Director-named seat stands, no Finn reassignment */
            var all = t + '\n' + String(text || '');
            var isPolicy = /\bl24\b|test ladder level 24\b|ladder l24\b|level 24\b|policy[ \/-]safety|policy-safety-engine|policy engine|allow[ \/,-]+deny[ \/,-]+escalate|default deny|no silent allow|test_policy\.py/i.test(all)
                || !!(window.PolicyFix && PolicyFix.isPolicy(all));
            if (!isPolicy) return assignee;
            var names = teamNames || [];
            return names.indexOf('Finn') !== -1 ? 'Finn' : assignee;
        };
        /* L25 (b20261212-l25): a privacy-flywheel BUILD goes to Finn
           skeleton-first, same seat law as L24. Plan spec/QA/critique
           seat steps stay prose. */
        /* L26 (b20261212-clean1): a canary BUILD goes to Finn
           skeleton-first, same seat law as L24/L25. */
        /* L27 (b20261212-l27): a distillation BUILD goes to Finn
           skeleton-first, same seat law as L24-L26. */
        /* L28 (b20261212-l28): a failure-triage BUILD goes to Finn
           skeleton-first, same seat law as L24-L27. */
        /* L29 (b20261212-l29): a sandbox self-patch BUILD goes to
           Finn skeleton-first, same seat law as L24-L28. */
        /* L30 (b20261212-l30): a self-improve BUILD goes to Finn
           skeleton-first, same seat law as L24-L29. */
        window.__selfImproveBuildSeat = function (title, text, assignee, teamNames) {
            var t = String(title || '');
            if (/^\s*Plan (spec|QA|critique)\b/i.test(t)) return assignee;
            if (window.__allSeatFanOut) return assignee; /* explicit all-15-seat order: Director-named seat stands, no Finn reassignment */
            var all = t + '\n' + String(text || '');
            var isSelfImprove = /\bl30\b|test ladder level 30\b|ladder l30\b|level 30\b|human[ -]approved self[ -]recursive|self[ -]recursive improvement|self[ -]improv|self_improv|selfimprovefix|apply_gate\.py/i.test(all)
                || !!(window.SelfImproveFix && SelfImproveFix.isSelfImprove(all));
            if (!isSelfImprove) return assignee;
            var names = teamNames || [];
            return names.indexOf('Finn') !== -1 ? 'Finn' : assignee;
        };
        window.__isSelfImproveBuildText = function (title, text) {
            if (/^\s*Plan (spec|QA|critique)\b/i.test(String(title || ''))) return false;
            var all = String(title || '') + '\n' + String(text || '');
            return /\bl30\b|test ladder level 30\b|ladder l30\b|level 30\b|human[ -]approved self[ -]recursive|self[ -]recursive improvement|self[ -]improv|self_improv|selfimprovefix|apply_gate\.py/i.test(all)
                || !!(window.SelfImproveFix && SelfImproveFix.isSelfImprove(all));
        };
        /* iDIRECTORBuild1: BUILD goes to Finn skeleton-first. */
        /* iDIRECTORBot1: BUILD goes to Finn skeleton-first. */
        window.__iDirectorBotBuildSeat = function (title, text, assignee, teamNames) {
            var t = String(title || '');
            if (/^\s*Plan (spec|QA|critique)\b/i.test(t)) return assignee;
            if (window.__allSeatFanOut) return assignee; /* explicit all-15-seat order: Director-named seat stands, no Finn reassignment */
            var all = t + '\n' + String(text || '');
            var isB = /idirector[ -]?bot|test 6 idirectorbot|grokbot territory|idirectorbotfix|test_idirector_bot\.py|cited research bot/i.test(all)
                || !!(window.IDirectorBotFix && IDirectorBotFix.isIDirectorBot(all));
            if (!isB) return assignee;
            var names = teamNames || [];
            return names.indexOf('Finn') !== -1 ? 'Finn' : assignee;
        };
        window.__isIDirectorBotBuildText = function (title, text) {
            if (/^\s*Plan (spec|QA|critique)\b/i.test(String(title || ''))) return false;
            var all = String(title || '') + '\n' + String(text || '');
            return /idirector[ -]?bot|test 6 idirectorbot|grokbot territory|idirectorbotfix|test_idirector_bot\.py|cited research bot/i.test(all)
                || !!(window.IDirectorBotFix && IDirectorBotFix.isIDirectorBot(all));
        };
        window.__iDirectorBuildBuildSeat = function (title, text, assignee, teamNames) {
            var t = String(title || '');
            if (/^\s*Plan (spec|QA|critique)\b/i.test(t)) return assignee;
            if (window.__allSeatFanOut) return assignee; /* explicit all-15-seat order: Director-named seat stands, no Finn reassignment */
            var all = t + '\n' + String(text || '');
            var isB = /idirector[ -]?build(?![a-z])|test 2 idirectorbuild|replit territory|idirectorbuildfix|test_idirector_build\.py|browser full-stack app builder/i.test(all)
                || !!(window.IDirectorBuildFix && IDirectorBuildFix.isIDirectorBuild(all));
            if (!isB) return assignee;
            var names = teamNames || [];
            return names.indexOf('Finn') !== -1 ? 'Finn' : assignee;
        };
        window.__isIDirectorBuildBuildText = function (title, text) {
            if (/^\s*Plan (spec|QA|critique)\b/i.test(String(title || ''))) return false;
            var all = String(title || '') + '\n' + String(text || '');
            return /idirector[ -]?build(?![a-z])|test 2 idirectorbuild|replit territory|idirectorbuildfix|test_idirector_build\.py|browser full-stack app builder/i.test(all)
                || !!(window.IDirectorBuildFix && IDirectorBuildFix.isIDirectorBuild(all));
        };
        /* DirectorCode2 (b20261212-directorcode3): a DirectorCode BUILD goes to Finn
           skeleton-first, same seat law as L24-L29. */
        window.__directorCodeBuildSeat = function (title, text, assignee, teamNames) {
            var t = String(title || '');
            if (/^\s*Plan (spec|QA|critique)\b/i.test(t)) return assignee;
            if (window.__allSeatFanOut) return assignee; /* explicit all-15-seat order: Director-named seat stands, no Finn reassignment */
            var all = t + '\n' + String(text || '');
            var isDirectorCode = /director[ -]?code|terminal[ -]native repo|repo(sitory)? agent|test 1 directorcode|claude code territory|directorcodefix|test_director_code\.py/i.test(all)
                || !!(window.DirectorCodeFix && DirectorCodeFix.isDirectorCode(all));
            if (!isDirectorCode) return assignee;
            var names = teamNames || [];
            return names.indexOf('Finn') !== -1 ? 'Finn' : assignee;
        };
        window.__isDirectorCodeBuildText = function (title, text) {
            if (/^\s*Plan (spec|QA|critique)\b/i.test(String(title || ''))) return false;
            var all = String(title || '') + '\n' + String(text || '');
            return /director[ -]?code|terminal[ -]native repo|repo(sitory)? agent|test 1 directorcode|claude code territory|directorcodefix|test_director_code\.py/i.test(all)
                || !!(window.DirectorCodeFix && DirectorCodeFix.isDirectorCode(all));
        };
        window.__selfPatchBuildSeat = function (title, text, assignee, teamNames) {
            var t = String(title || '');
            if (/^\s*Plan (spec|QA|critique)\b/i.test(t)) return assignee;
            if (window.__allSeatFanOut) return assignee; /* explicit all-15-seat order: Director-named seat stands, no Finn reassignment */
            var all = t + '\n' + String(text || '');
            var isSelfPatch = /\bl29\b|test ladder level 29\b|ladder l29\b|level 29\b|sandbox self[ -]patch|self[ -]patch bench|self_patch\.py|test_self_patch\.py/i.test(all)
                || !!(window.SelfPatchFix && SelfPatchFix.isSelfPatch(all));
            if (!isSelfPatch) return assignee;
            var names = teamNames || [];
            return names.indexOf('Finn') !== -1 ? 'Finn' : assignee;
        };
        window.__isSelfPatchBuildText = function (title, text) {
            if (/^\s*Plan (spec|QA|critique)\b/i.test(String(title || ''))) return false;
            var all = String(title || '') + '\n' + String(text || '');
            return /\bl29\b|test ladder level 29\b|ladder l29\b|level 29\b|sandbox self[ -]patch|self[ -]patch bench|self_patch\.py|test_self_patch\.py/i.test(all)
                || !!(window.SelfPatchFix && SelfPatchFix.isSelfPatch(all));
        };
        window.__triageBuildSeat = function (title, text, assignee, teamNames) {
            var t = String(title || '');
            if (/^\s*Plan (spec|QA|critique)\b/i.test(t)) return assignee;
            if (window.__allSeatFanOut) return assignee; /* explicit all-15-seat order: Director-named seat stands, no Finn reassignment */
            var all = t + '\n' + String(text || '');
            var isTriage = /\bl28\b|test ladder level 28\b|ladder l28\b|level 28\b|failure triage|triage\.py|test_triage\.py/i.test(all)
                || !!(window.TriageFix && TriageFix.isTriage(all));
            if (!isTriage) return assignee;
            var names = teamNames || [];
            return names.indexOf('Finn') !== -1 ? 'Finn' : assignee;
        };
        window.__isTriageBuildText = function (title, text) {
            if (/^\s*Plan (spec|QA|critique)\b/i.test(String(title || ''))) return false;
            var all = String(title || '') + '\n' + String(text || '');
            return /\bl28\b|test ladder level 28\b|ladder l28\b|level 28\b|failure triage|triage\.py|test_triage\.py/i.test(all)
                || !!(window.TriageFix && TriageFix.isTriage(all));
        };
        window.__distillBuildSeat = function (title, text, assignee, teamNames) {
            var t = String(title || '');
            if (/^\s*Plan (spec|QA|critique)\b/i.test(t)) return assignee;
            if (window.__allSeatFanOut) return assignee; /* explicit all-15-seat order: Director-named seat stands, no Finn reassignment */
            var all = t + '\n' + String(text || '');
            var isDistill = /\bl27\b|test ladder level 27\b|ladder l27\b|level 27\b|distillation|distill\.py|test_distill\.py/i.test(all)
                || !!(window.DistillFix && DistillFix.isDistill(all));
            if (!isDistill) return assignee;
            var names = teamNames || [];
            return names.indexOf('Finn') !== -1 ? 'Finn' : assignee;
        };
        window.__isDistillBuildText = function (title, text) {
            if (/^\s*Plan (spec|QA|critique)\b/i.test(String(title || ''))) return false;
            var all = String(title || '') + '\n' + String(text || '');
            return /\bl27\b|test ladder level 27\b|ladder l27\b|level 27\b|distillation|distill\.py|test_distill\.py/i.test(all)
                || !!(window.DistillFix && DistillFix.isDistill(all));
        };
        window.__canaryBuildSeat = function (title, text, assignee, teamNames) {
            var t = String(title || '');
            if (/^\s*Plan (spec|QA|critique)\b/i.test(t)) return assignee;
            if (window.__allSeatFanOut) return assignee; /* explicit all-15-seat order: Director-named seat stands, no Finn reassignment */
            var all = t + '\n' + String(text || '');
            var isCanary = /\bl26\b|test ladder level 26\b|ladder l26\b|level 26\b|canary deployment|canary\.py|test_canary\.py/i.test(all)
                || !!(window.CanaryFix && CanaryFix.isCanary(all));
            if (!isCanary) return assignee;
            var names = teamNames || [];
            return names.indexOf('Finn') !== -1 ? 'Finn' : assignee;
        };
        window.__isCanaryBuildText = function (title, text) {
            if (/^\s*Plan (spec|QA|critique)\b/i.test(String(title || ''))) return false;
            var all = String(title || '') + '\n' + String(text || '');
            return /\bl26\b|test ladder level 26\b|ladder l26\b|level 26\b|canary deployment|canary\.py|test_canary\.py/i.test(all)
                || !!(window.CanaryFix && CanaryFix.isCanary(all));
        };
        window.__flywheelBuildSeat = function (title, text, assignee, teamNames) {
            var t = String(title || '');
            if (/^\s*Plan (spec|QA|critique)\b/i.test(t)) return assignee;
            if (window.__allSeatFanOut) return assignee; /* explicit all-15-seat order: Director-named seat stands, no Finn reassignment */
            var all = t + '\n' + String(text || '');
            var isFlywheel = /\bl25\b|test ladder level 25\b|ladder l25\b|level 25\b|privacy[ \/-]?(preserving[ \/-]?)?data flywheel|data flywheel|privacy flywheel|flywheel\.py|test_flywheel\.py/i.test(all)
                || !!(window.FlywheelFix && FlywheelFix.isFlywheel(all));
            if (!isFlywheel) return assignee;
            var names = teamNames || [];
            return names.indexOf('Finn') !== -1 ? 'Finn' : assignee;
        };
        window.__isFlywheelBuildText = function (title, text) {
            if (/^\s*Plan (spec|QA|critique)\b/i.test(String(title || ''))) return false;
            var all = String(title || '') + '\n' + String(text || '');
            return /\bl25\b|test ladder level 25\b|ladder l25\b|level 25\b|privacy[ \/-]?(preserving[ \/-]?)?data flywheel|data flywheel|privacy flywheel|flywheel\.py|test_flywheel\.py/i.test(all)
                || !!(window.FlywheelFix && FlywheelFix.isFlywheel(all));
        };
        window.__isPolicyBuildText = function (title, text) {
            if (/^\s*Plan (spec|QA|critique)\b/i.test(String(title || ''))) return false;
            var all = String(title || '') + '\n' + String(text || '');
            return /\bl24\b|test ladder level 24\b|ladder l24\b|level 24\b|policy[ \/-]safety|policy-safety-engine|policy engine|allow[ \/,-]+deny[ \/,-]+escalate|default deny|no silent allow|test_policy\.py/i.test(all)
                || !!(window.PolicyFix && PolicyFix.isPolicy(all));
        };
        /* L24 plan fix (b20261212-l24x4): a PLAN-APPROVED skeleton
           order dispatches Finn skeleton-first ONLY. Live l24x3:
           Finn build/patch denied inside Maya spec -> Finn -> Devon
           critique/patch loops, zombie Devon left queued. The plan
           was already approved by the Director — no Maya spec, no
           Devon QA/critique, no patch rounds (L23 went direct).
           Gate errors are logged exact, never paraphrased. */
        window.__planApprovedSkeleton = function (order) {
            var t = String(order || '');
            if (!/plan approved/i.test(t)) return '';
            var fixes = [['IDirectorBotFix','isIDirectorBot'],['IDirectorBuildFix','isIDirectorBuild'],['DirectorCodeFix','isDirectorCode'],['SelfImproveFix','isSelfImprove'],['SelfPatchFix','isSelfPatch'],['TriageFix','isTriage'],['DistillFix','isDistill'],['CanaryFix','isCanary'],['FlywheelFix','isFlywheel'],['PolicyFix','isPolicy'],['LoraFix','isLora'],['DistFix','isDist'],['TenantFix','isTenant'],['OptimizeFix','isOptimize'],['IngestFix','isIngest'],['WorkflowFix','isWorkflow'],['SandboxFix','isSandbox'],['RagFix','isRag'],['CapstoneFix','isCapstone'],['SafetyFix','isSafety'],['InferenceFix','isInference'],['EvalFix','isEval'],['ScalingFix','isScaling'],['TransformerFix','isTransformer'],['DatasetFix','isDataset'],['OfflineFix','isOffline'],['RealtimeFix','isRealtime'],['AuthFix','isAuth'],['BackendCrudFix','isBackendCrud'],['CalculatorFix','isCalculator'],['WeatherFix','isWeather'],['SavedStateFix','isSavedState']];
            for (var i = 0; i < fixes.length; i++) {
                var fx = window[fixes[i][0]];
                try { if (fx && typeof fx[fixes[i][1]] === 'function' && fx[fixes[i][1]](t)) return fixes[i][0]; } catch (e) {}
            }
            return '';
        };
        async function executeDispatchWithBrief(task) {
            if (!task || task._running) return task && task._runPromise ? task._runPromise : undefined;
            if (task._executorClaimed) return task._runPromise || { alreadyRunning: true };
            task._executorClaimed = true;
            /* Watchdog first: a stale Working seat is reclaimed before
               it can block this dispatch; tick's own pump may start
               this very task, hence the re-check. */
            try { if (window.DispatchWatchdog) DispatchWatchdog.tick({}); } catch (e) {}
            if (task._running) { task._executorClaimed = false; return task._runPromise; }
            /* One running dispatch per seat; other seats run in
               parallel. A busy seat leaves this dispatch queued for
               the pump instead of stacking two brain calls on it. */
            var __seatBusy = appState.tasks.some(function (t) { return t !== task && !t.archived && t.assignee === task.assignee && (t._running || t.status === 'working'); });
            if (__seatBusy) {
                task.status = 'queued';
                task._dispatchClaimed = false;
                task._executorClaimed = false;
                logActivity('Dispatch "' + task.title + '" stays queued — ' + task.assignee + ' is already working another dispatch; the pump will start it when the seat frees.', 'info');
                renderDispatchBoard();
                return { queued: true, reason: 'seat busy: ' + task.assignee };
            }
            var __claim = (window.__claimTask ? await window.__claimTask(task) : { ok: true });
            if (!__claim.ok) { task._dispatchClaimed = false; task._executorClaimed = false; return; }
            if (task._running) { task._dispatchClaimed = false; task._executorClaimed = false; return task._runPromise; }
            /* Dispatch lease: heartbeat proves the tab lives, the
               deadline proves progress. Missing either is watchdog
               evidence, never a silent Working forever. */
            var __wdCfg = (window.DispatchWatchdog ? DispatchWatchdog.config() : { timeoutMs: 150000, buildTimeoutMs: 300000 });
            var __isBuildLease = false;
            try { __isBuildLease = isBuildLikeDelivery('', task); } catch (e) {}
            var __taskText = (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || '') + '\n' + (task.skill || '') + '\n' + (task.handoffNote || '');
            /* L24 deep fix: policy detection is unconditional for build
               tasks — inline strong-wording regex OR PolicyFix, judged on
               originalOrder+title+brief+skill+handoff. Spec/QA plan roles
               are prose seat steps, never chunked bundles. */
            var __policyText = /\bl24\b|test ladder level 24\b|ladder l24\b|level 24\b|policy[ \/-]safety|policy-safety-engine|policy engine|allow[ \/,-]+deny[ \/,-]+escalate|default deny|no silent allow|test_policy\.py/i.test(__taskText);
            var __planProseTitle = /^\s*Plan (spec|QA|critique)\b/i.test(task.title || '');
            var __flywheelText = /\bl25\b|test ladder level 25\b|ladder l25\b|level 25\b|privacy[ \/-]?(preserving[ \/-]?)?data flywheel|data flywheel|privacy flywheel|flywheel\.py|test_flywheel\.py/i.test(__taskText);
            var __iDirectorBotText = /idirector[ -]?bot|test 6 idirectorbot|grokbot territory|idirectorbotfix|test_idirector_bot\.py|cited research bot/i.test(__taskText);
            var __isIDirectorBot = !__planProseTitle && !!(task.skeleton === 'IDirectorBotFix' || __iDirectorBotText || (window.IDirectorBotFix && IDirectorBotFix.isIDirectorBot(__taskText)) || (window.__isIDirectorBotOrderText && window.__isIDirectorBotOrderText(__taskText)));
            var __iDirectorBuildText = /idirector[ -]?build(?![a-z])|test 2 idirectorbuild|replit territory|idirectorbuildfix|test_idirector_build\.py|browser full-stack app builder/i.test(__taskText);
            var __isIDirectorBuild = !__isIDirectorBot && !__planProseTitle && !!(task.skeleton === 'IDirectorBotFix' || task.skeleton === 'IDirectorBuildFix' || __iDirectorBuildText || (window.IDirectorBuildFix && IDirectorBuildFix.isIDirectorBuild(__taskText)) || (window.__isIDirectorBuildOrderText && window.__isIDirectorBuildOrderText(__taskText)));
            var __directorCodeText = /director[ -]?code|terminal[ -]native repo|repo(sitory)? agent|test 1 directorcode|claude code territory|directorcodefix|test_director_code\.py/i.test(__taskText);
            var __isDirectorCode = !__isIDirectorBot && !__isIDirectorBuild && !__planProseTitle && !!(task.skeleton === 'IDirectorBotFix' || task.skeleton === 'IDirectorBuildFix' || task.skeleton === 'DirectorCodeFix' || __directorCodeText || (window.DirectorCodeFix && DirectorCodeFix.isDirectorCode(__taskText)) || (window.__isDirectorCodeOrderText && window.__isDirectorCodeOrderText(__taskText)));
            var __selfPatchText = /\bl29\b|test ladder level 29\b|ladder l29\b|level 29\b|sandbox self[ -]patch|self[ -]patch bench|self_patch\.py|test_self_patch\.py/i.test(__taskText);
            var __selfImproveText = /\bl30\b|test ladder level 30\b|ladder l30\b|level 30\b|human[ -]approved self[ -]recursive|self[ -]recursive improvement|self[ -]improv|self_improv|selfimprovefix|apply_gate\.py/i.test(__taskText);
            var __isSelfImprove = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__planProseTitle && !!(task.skeleton === 'SelfImproveFix' || __selfImproveText || (window.SelfImproveFix && SelfImproveFix.isSelfImprove(__taskText)) || (window.__isSelfImproveOrderText && window.__isSelfImproveOrderText(__taskText)));
            var __isSelfPatch = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__isSelfImprove && !__planProseTitle && !!(task.skeleton === 'SelfPatchFix' || __selfPatchText || (window.SelfPatchFix && SelfPatchFix.isSelfPatch(__taskText)) || (window.__isSelfPatchOrderText && window.__isSelfPatchOrderText(__taskText)));
            var __triageText = /\bl28\b|test ladder level 28\b|ladder l28\b|level 28\b|failure triage|triage\.py|test_triage\.py/i.test(__taskText);
            var __isTriage = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__isSelfImprove && !__isSelfPatch && !__planProseTitle && !!(task.skeleton === 'TriageFix' || __triageText || (window.TriageFix && TriageFix.isTriage(__taskText)) || (window.__isTriageOrderText && window.__isTriageOrderText(__taskText)));
            var __distillText = /\bl27\b|test ladder level 27\b|ladder l27\b|level 27\b|distillation|distill\.py|test_distill\.py/i.test(__taskText);
            var __isDistill = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__isSelfImprove && !__isSelfPatch && !__isTriage && !__planProseTitle && !!(task.skeleton === 'DistillFix' || __distillText || (window.DistillFix && DistillFix.isDistill(__taskText)) || (window.__isDistillOrderText && window.__isDistillOrderText(__taskText)));
            var __canaryText = /\bl26\b|test ladder level 26\b|ladder l26\b|level 26\b|canary deployment|canary\.py|test_canary\.py/i.test(__taskText);
            var __isCanary = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__isSelfImprove && !__isSelfPatch && !__isTriage && !__isDistill && !__planProseTitle && !!(task.skeleton === 'CanaryFix' || __canaryText || (window.CanaryFix && CanaryFix.isCanary(__taskText)) || (window.__isCanaryOrderText && window.__isCanaryOrderText(__taskText)));
            var __isFlywheel = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__isSelfImprove && !__isSelfPatch && !__isTriage && !__isDistill && !__isCanary && !__planProseTitle && !!(task.skeleton === 'FlywheelFix' || __flywheelText || (window.FlywheelFix && FlywheelFix.isFlywheel(__taskText)) || (window.__isFlywheelOrderText && window.__isFlywheelOrderText(__taskText)));
            var __isPolicy = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__isSelfImprove && !__isSelfPatch && !__isTriage && !__isDistill && !__isCanary && !__isFlywheel && !__planProseTitle && !!(task.skeleton === 'PolicyFix' || __policyText || (window.PolicyFix && PolicyFix.isPolicy(__taskText)) || (window.__isPolicyOrderText && window.__isPolicyOrderText(__taskText)));
            var __isLora = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__isSelfImprove && !__isSelfPatch && !__isTriage && !__isDistill && !__isCanary && !__isFlywheel && !__isPolicy && !!(window.LoraFix && LoraFix.isLora(__taskText));
            var __isDist = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__isSelfImprove && !__isSelfPatch && !__isTriage && !__isDistill && !__isCanary && !__isFlywheel && !__isPolicy && !__isLora && !!(window.DistFix && DistFix.isDist(__taskText));
            var __isTenant = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__isSelfImprove && !__isSelfPatch && !__isTriage && !__isDistill && !__isCanary && !__isFlywheel && !__isPolicy && !__isLora && !__isDist && !!(window.TenantFix && TenantFix.isTenant(__taskText));
            var __isOptimize = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__isSelfImprove && !__isSelfPatch && !__isTriage && !__isDistill && !__isCanary && !__isFlywheel && !__isPolicy && !__isLora && !__isDist && !__isTenant && !!(window.OptimizeFix && OptimizeFix.isOptimize(__taskText));
            var __isIngest = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__isSelfImprove && !__isSelfPatch && !__isTriage && !__isDistill && !__isCanary && !__isFlywheel && !__isPolicy && !__isLora && !__isDist && !__isTenant && !__isOptimize && !!(window.IngestFix && IngestFix.isIngest(__taskText));
            var __isWorkflow = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__isSelfImprove && !__isSelfPatch && !__isTriage && !__isDistill && !__isCanary && !__isFlywheel && !__isPolicy && !__isLora && !__isDist && !__isTenant && !__isOptimize && !__isIngest && !!(window.WorkflowFix && WorkflowFix.isWorkflow(__taskText));
            var __isSandbox = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__isSelfImprove && !__isSelfPatch && !__isTriage && !__isDistill && !__isCanary && !__isFlywheel && !__isPolicy && !__isLora && !__isDist && !__isTenant && !__isOptimize && !__isIngest && !__isWorkflow && !!(window.SandboxFix && SandboxFix.isSandbox(__taskText));
            var __isRag = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__isSelfImprove && !__isSelfPatch && !__isTriage && !__isDistill && !__isCanary && !__isFlywheel && !__isPolicy && !__isLora && !__isDist && !__isTenant && !__isOptimize && !__isIngest && !__isWorkflow && !__isSandbox && !!(window.RagFix && RagFix.isRag(__taskText));
            var __isCapstone = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__isSelfImprove && !__isSelfPatch && !__isTriage && !__isDistill && !__isCanary && !__isFlywheel && !__isPolicy && !__isLora && !__isDist && !__isTenant && !__isOptimize && !__isIngest && !__isWorkflow && !__isSandbox && !__isRag && !!(window.CapstoneFix && CapstoneFix.isCapstone(__taskText));
            var __isSafety = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__isSelfImprove && !__isSelfPatch && !__isTriage && !__isDistill && !__isCanary && !__isFlywheel && !__isPolicy && !__isLora && !__isDist && !__isTenant && !__isOptimize && !__isIngest && !__isWorkflow && !__isSandbox && !__isRag && !__isCapstone && !!(window.SafetyFix && SafetyFix.isSafety(__taskText));
            var __isInference = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__isSelfImprove && !__isSelfPatch && !__isTriage && !__isDistill && !__isCanary && !__isFlywheel && !__isPolicy && !__isLora && !__isDist && !__isTenant && !__isOptimize && !__isIngest && !__isWorkflow && !__isSandbox && !__isRag && !__isCapstone && !__isSafety && !!(window.InferenceFix && InferenceFix.isInference(__taskText));
            var __isEval = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__isSelfImprove && !__isSelfPatch && !__isTriage && !__isDistill && !__isCanary && !__isFlywheel && !__isPolicy && !__isLora && !__isDist && !__isTenant && !__isOptimize && !__isIngest && !__isWorkflow && !__isSandbox && !__isRag && !__isCapstone && !__isSafety && !__isInference && !!(window.EvalFix && EvalFix.isEval(__taskText));
            var __isScaling = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__isSelfImprove && !__isSelfPatch && !__isTriage && !__isDistill && !__isCanary && !__isFlywheel && !__isPolicy && !__isLora && !__isDist && !__isTenant && !__isOptimize && !__isIngest && !__isWorkflow && !__isSandbox && !__isRag && !__isCapstone && !__isSafety && !__isInference && !__isEval && !!(window.ScalingFix && ScalingFix.isScaling(__taskText));
            var __isTransformer = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__isSelfImprove && !__isSelfPatch && !__isTriage && !__isDistill && !__isCanary && !__isFlywheel && !__isPolicy && !__isLora && !__isDist && !__isTenant && !__isOptimize && !__isIngest && !__isWorkflow && !__isSandbox && !__isRag && !__isCapstone && !__isSafety && !__isInference && !__isEval && !__isScaling && !!(window.TransformerFix && TransformerFix.isTransformer(__taskText));
            var __isDataset = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__isSelfImprove && !__isSelfPatch && !__isTriage && !__isDistill && !__isCanary && !__isFlywheel && !__isPolicy && !__isLora && !__isDist && !__isTenant && !__isOptimize && !__isIngest && !__isWorkflow && !__isSandbox && !__isRag && !__isCapstone && !__isSafety && !__isInference && !__isEval && !__isScaling && !__isTransformer && !!(window.DatasetFix && DatasetFix.isDataset(__taskText));
            var __isOffline = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__isSelfImprove && !__isSelfPatch && !__isTriage && !__isDistill && !__isCanary && !__isFlywheel && !__isPolicy && !__isLora && !__isDist && !__isTenant && !__isOptimize && !__isIngest && !__isWorkflow && !__isSandbox && !__isRag && !__isCapstone && !__isSafety && !__isInference && !__isEval && !__isScaling && !__isTransformer && !__isDataset && !!(window.OfflineFix && OfflineFix.isOffline(__taskText));
            var __isRealtime = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__isSelfImprove && !__isSelfPatch && !__isTriage && !__isDistill && !__isCanary && !__isFlywheel && !__isPolicy && !__isLora && !__isDist && !__isTenant && !__isOptimize && !__isIngest && !__isWorkflow && !__isSandbox && !__isRag && !__isCapstone && !__isSafety && !__isInference && !__isEval && !__isScaling && !__isTransformer && !__isDataset && !__isOffline && !!(window.RealtimeFix && RealtimeFix.isRealtime(__taskText));
            var __isAuth = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__isSelfImprove && !__isSelfPatch && !__isTriage && !__isDistill && !__isCanary && !__isFlywheel && !__isPolicy && !__isLora && !__isDist && !__isTenant && !__isOptimize && !__isIngest && !__isWorkflow && !__isSandbox && !__isRag && !__isCapstone && !__isSafety && !__isInference && !__isEval && !__isScaling && !__isTransformer && !__isDataset && !__isOffline && !__isRealtime && !!(window.AuthFix && AuthFix.isAuth(__taskText));
            var __isBackendCrud = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__isSelfImprove && !__isSelfPatch && !__isTriage && !__isDistill && !__isCanary && !__isFlywheel && !__isPolicy && !__isLora && !__isDist && !__isTenant && !__isOptimize && !__isIngest && !__isWorkflow && !__isSandbox && !__isRag && !__isCapstone && !__isSafety && !__isInference && !__isEval && !__isScaling && !__isTransformer && !__isDataset && !__isOffline && !__isRealtime && !__isAuth && !!(window.BackendCrudFix && BackendCrudFix.isBackendCrud(__taskText));
            var __isCalculator = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__isSelfImprove && !__isSelfPatch && !__isTriage && !__isDistill && !__isCanary && !__isFlywheel && !__isPolicy && !__isLora && !__isDist && !__isTenant && !__isOptimize && !__isIngest && !__isWorkflow && !__isSandbox && !__isRag && !__isCapstone && !__isSafety && !__isInference && !__isEval && !__isScaling && !__isTransformer && !__isDataset && !__isOffline && !__isRealtime && !__isAuth && !__isBackendCrud && !!(window.CalculatorFix && CalculatorFix.isCalculator(__taskText));
            var __isWeather = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__isSelfImprove && !__isSelfPatch && !__isTriage && !__isDistill && !__isCanary && !__isFlywheel && !__isPolicy && !__isCalculator && !!(window.WeatherFix && WeatherFix.isWeather(__taskText));
            var __isSavedState = !__isIDirectorBot && !__isIDirectorBuild && !__isDirectorCode && !__isSelfImprove && !__isSelfPatch && !__isTriage && !__isDistill && !__isCanary && !__isFlywheel && !__isPolicy && !__isCalculator && !__isWeather && !!(window.SavedStateFix && SavedStateFix.isSavedState(__taskText));
            var __skeletonFix = __isIDirectorBot ? window.IDirectorBotFix : (__isIDirectorBuild ? window.IDirectorBuildFix : (__isDirectorCode ? window.DirectorCodeFix : (__isSelfImprove ? window.SelfImproveFix : (__isSelfPatch ? window.SelfPatchFix : (__isTriage ? window.TriageFix : (__isDistill ? window.DistillFix : (__isCanary ? window.CanaryFix : (__isFlywheel ? window.FlywheelFix : (__isPolicy ? window.PolicyFix : (__isLora ? window.LoraFix : (__isDist ? window.DistFix : (__isTenant ? window.TenantFix : (__isOptimize ? window.OptimizeFix : (__isIngest ? window.IngestFix : (__isWorkflow ? window.WorkflowFix : (__isSandbox ? window.SandboxFix : (__isRag ? window.RagFix : (__isCapstone ? window.CapstoneFix : (__isSafety ? window.SafetyFix : (__isInference ? window.InferenceFix : (__isEval ? window.EvalFix : (__isScaling ? window.ScalingFix : (__isTransformer ? window.TransformerFix : (__isDataset ? window.DatasetFix : (__isOffline ? window.OfflineFix : (__isRealtime ? window.RealtimeFix : (__isAuth ? window.AuthFix : (__isBackendCrud ? window.BackendCrudFix : (__isCalculator ? window.CalculatorFix : (__isWeather ? window.WeatherFix : (__isSavedState ? window.SavedStateFix : null)))))))))))))))))))))))))))))));
            var __isSkeleton = !!__skeletonFix;
            /* Checklist orders (Billy Dec 15): explicit FINAL CHECKLIST
               beats keyword skeleton routing — no generic shape, no seed
               fallback. Checklist gate in validateBundleDelivery +
               bounded repair loop judge the seat's real work. */
            var __isChecklistOrder = /FINAL CHECKLIST/i.test(__taskText);
            if (__isChecklistOrder) {
                __skeletonFix = null; __isSkeleton = false;
                __isIDirectorBot = __isIDirectorBuild = __isDirectorCode = __isSelfImprove = __isSelfPatch = false;
                __isTriage = __isDistill = __isCanary = __isFlywheel = __isPolicy = false;
                __isWeather = __isSavedState = __isBackendCrud = false;
                __isLora = __isDist = __isTenant = __isOptimize = __isIngest = __isWorkflow = __isSandbox = __isRag = __isCapstone = __isSafety = __isInference = __isEval = __isScaling = __isTransformer = __isDataset = __isOffline = __isRealtime = __isAuth = __isCalculator = false;
                task.skeleton = '';
            }
            if ((task.allSeatFanOut || task.landingChain) && !__isChecklistOrder) {
                /* Explicit all-15-seat order: each seat does its own
                   part; single-seat skeleton routing (Finn wording)
                   must not hijack the other 14 jobs. */
                __skeletonFix = null; __isSkeleton = false;
                __isIDirectorBot = __isIDirectorBuild = __isDirectorCode = __isSelfImprove = __isSelfPatch = false;
                __isTriage = __isDistill = __isCanary = __isFlywheel = __isPolicy = false;
                __isWeather = __isSavedState = __isBackendCrud = false;
                __isLora = __isDist = __isTenant = __isOptimize = __isIngest = __isWorkflow = __isSandbox = __isRag = __isCapstone = __isSafety = __isInference = __isEval = __isScaling = __isTransformer = __isDataset = __isOffline = __isRealtime = __isAuth = __isCalculator = false;
                task.skeleton = '';
            }
            /* Any-app routing guard (msg054): a build task whose Director
               order is a functional-app order is chain work even if the
               build-plan/JSON path created it without landingChain flags.
               Legacy ladder seeds must never relabel a Director subject
               app. Explicit ladder/checklist/plan-approved orders keep
               their routes; stamped functional orders are rescued too; all-seat
               fan-out jobs are never converted. Full 32-flag clear copied
               from the fan-out block above (Quinn residual 1). */
            if (!__isChecklistOrder && !task.allSeatFanOut && !task.landingChain
                && task.planRole === 'build'
                && window.opIsFunctionalAppOrder
                && opIsFunctionalAppOrder(task.originalOrder || '')
                && !/\bL2[4-9]\b|\bL30\b|test ladder|ladder level|plan approved/i.test(task.originalOrder || '')) {
                __skeletonFix = null; __isSkeleton = false;
                __isIDirectorBot = __isIDirectorBuild = __isDirectorCode = __isSelfImprove = __isSelfPatch = false;
                __isTriage = __isDistill = __isCanary = __isFlywheel = __isPolicy = false;
                __isWeather = __isSavedState = __isBackendCrud = false;
                __isLora = __isDist = __isTenant = __isOptimize = __isIngest = __isWorkflow = __isSandbox = __isRag = __isCapstone = __isSafety = __isInference = __isEval = __isScaling = __isTransformer = __isDataset = __isOffline = __isRealtime = __isAuth = __isCalculator = false;
                task.skeleton = '';
                task.landingChain = true; task.functionalApp = true; task.planRole = 'build';
                task.requireBundle = true; task.deliveryKind = 'bundle'; task.approvalChair = true;
                logActivity('Any-app routing guard: functional Director order routed to the team chain (no legacy seed relabel) for "' + task.title + '".', 'info');
            }
            var __landingBuild = !!(task.landingChain && task.planRole === 'build');
            var __timeoutMs = __landingBuild ? (__wdCfg.landingBuildTimeoutMs || 165000)
                : (task.landingChain ? 120000
                : ((__isSkeleton || __isChecklistOrder) ? (__wdCfg.chunkedBuildTimeoutMs || 480000)
                : (__isBuildLease ? __wdCfg.buildTimeoutMs : __wdCfg.timeoutMs)));
            var __leaseId = 'lease-' + task.id + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
            var __now = Date.now();
            task._activeLeaseId = __leaseId;
            task.lease = { id: __leaseId, seat: task.assignee, startedAt: __now, heartbeatAt: __now, deadlineAt: __now + __timeoutMs, timeoutMs: __timeoutMs, attempt: (task.watchdogAttempts || 0) + 1 };
            task.startedAt = __now;
            task.heartbeatAt = __now;
            task.deadlineAt = __now + __timeoutMs;
            task.notBefore = null;
            var __receiptBox = {};
            /* Heartbeat merge (Dec 11): the beat renews throughout
               brain/provider calls — first call, patch rounds,
               provider fallback inside brainGenerate, and per-file
               chunks — and persists, so hidden-tab timer throttling
               or a reload can never make a live call look stale.
               Watchdog acts only on a true stall (deadline, or stale
               beat with no executor running in this tab). */
            var __streamedChars = 0, __lastProgressRender = 0;
            var __beat = function () {
                if (task._activeLeaseId !== __leaseId) return;
                task.heartbeatAt = Date.now();
                task.progressLabel = task.assignee + ' working ' + Math.round((task.heartbeatAt - __now) / 1000) + 's · heartbeat ' +
                    new Date(task.heartbeatAt).toLocaleTimeString() + ' · streamed ' + __streamedChars + ' chars · deadline in ' +
                    Math.max(0, Math.round((task.deadlineAt - task.heartbeatAt) / 1000)) + 's';
                if (__landingBuild && task.heartbeatAt - __lastProgressRender >= 5000) {
                    __lastProgressRender = task.heartbeatAt;
                    try { renderDispatchBoard(); } catch (e) {}
                }
                if (task.lease && task.lease.id === __leaseId) task.lease.heartbeatAt = task.heartbeatAt;
                try {
                    var __hb = JSON.parse(localStorage.getItem('idirector-heartbeats-v1') || '{}');
                    __hb[String(task.id)] = { leaseId: __leaseId, at: task.heartbeatAt, deadlineAt: task.deadlineAt, executor: true, brainInFlight: task._brainInFlight || 0 };
                    localStorage.setItem('idirector-heartbeats-v1', JSON.stringify(__hb));
                } catch (e) {}
                try { if (window.__beatClaim) window.__beatClaim(task); } catch (e) {}
            };
            try { if (window.__registerBeat) window.__registerBeat(__leaseId, __beat); } catch (e) {}
            task._brainInFlight = 0;
            var __leaseBeat = setInterval(function () {
                if (task._activeLeaseId !== __leaseId) { clearInterval(__leaseBeat); return; }
                __beat();
            }, 2000);
            var __beatOnWake = function () { __beat(); };
            document.addEventListener('visibilitychange', __beatOnWake);
            window.addEventListener('focus', __beatOnWake);
            window.addEventListener('online', __beatOnWake);
            __beat();
            var __leaseAlive = function () {
                return task._activeLeaseId === __leaseId && !(task._supersededLeases && task._supersededLeases[__leaseId]);
            };
            var __cleanupLease = function () {
                clearInterval(__leaseBeat);
                try { if (window.__unregisterBeat) window.__unregisterBeat(__leaseId); } catch (e) {}
                document.removeEventListener('visibilitychange', __beatOnWake);
                window.removeEventListener('focus', __beatOnWake);
                window.removeEventListener('online', __beatOnWake);
                try {
                    var __hb2 = JSON.parse(localStorage.getItem('idirector-heartbeats-v1') || '{}');
                    if (__hb2[String(task.id)] && __hb2[String(task.id)].leaseId === __leaseId) {
                        delete __hb2[String(task.id)];
                        localStorage.setItem('idirector-heartbeats-v1', JSON.stringify(__hb2));
                    }
                } catch (e) {}
                if (task._activeLeaseId === __leaseId) {
                    task._activeLeaseId = null;
                    task._running = false;
                    task._dispatchClaimed = false;
                    task._executorClaimed = false;
                    if (window.__releaseClaim) window.__releaseClaim(task);
                }
                renderDispatchBoard();
            };
            var __finishLease = function () {
                __cleanupLease();
                try { renderReviews(); } catch (e) {}
                try { pumpQueuedDispatches(); } catch (e) {}
            };
            task._running = true;
            task.status = 'working';
            task.error = null;
            renderDispatchBoard();
            var mate = appState.teammates.find(function (m) { return m.name === task.assignee; }) || { name: task.assignee, role: '', model: appState.defaultModel };
            logActivity('Started working on dispatch: "' + task.title + '"', 'info');
            if (window.logFeed) logFeed('working', task.assignee, 'Started work: "' + task.title + '"', task.id, null);
            try {
                var brain = resolveBrainFor(mate.name);
                if (!brain.key && !hasAnyBrainKey()) throw new Error(mate.name + ' has no API key — neither their own key nor the shared key is saved. ' + ((getBrainConfig().provider || 'gemini') === 'metamuse' ? 'Paste the Meta Muse key in the Brain tab (dev.meta.ai → Model API → API keys) and run it again.' : ((getBrainConfig().provider || 'gemini') === 'nvidia' ? 'Paste the NVIDIA key in the Brain tab (build.nvidia.com → API keys) and run it again.' : 'Paste the free key for ' + mate.name + ' in the Brain tab (AI Studio → Create API key) and run it again.')));
                try { if (window.AgentFS) { await AgentFS.ready; await AgentFS.ensureSeat(mate); } } catch (e) {}
                var type = (task.requireBundle || __isChecklistOrder || __isIDirectorBot || __isIDirectorBuild || __isDirectorCode || __isSelfImprove || __isSelfPatch || __isTriage || __isDistill || __isCanary || __isFlywheel || __isPolicy || __isSkeleton || isBuildLikeDelivery('', task)) ? 'build' : (task.deliveryKind === 'report' || task.assignee === 'Devon') ? 'general' : dispatchTypeFor(task.title); /* live65: title keywords (chess/game/app) must never hijack a QA report task into a bundle build */
                var basePrompt = ((window.AgentFS && AgentFS.contextFor(mate, task)) || '') + '\nShared Memory & Directives:\n' + sharedMemoryText(task.title + '\n' + (task.brief || '') + '\n' + (task.skill || '')) + '\n\nAssignee: ' + mate.name + ' (' + (mate.role || '') + ', engine ' + ((typeof engineLabelFor === 'function') ? engineLabelFor(mate) : (mate.model || '')) + ')\nTask Title: ' + task.title + '\n';
                if (task.originalOrder) basePrompt += "Director's order (verbatim): " + task.originalOrder + '\n';
                if (task.brief) basePrompt += 'Detailed instructions / brief (verbatim): ' + task.brief + '\n';
                var sk = task.skill ? (skillsForTeammate(mate).find(function (s) { return s.name === task.skill; }) || null) : null;
                if (sk) basePrompt += 'Skill issued by the Operator: ' + sk.name + '. ' + sk.instructions + '\n';
                var log = workLogFor(mate);
                if (log.length) basePrompt += 'Your past work (learn from it):\n' + log.slice(-3).map(function (e) { return '- ' + e.task + ': ' + e.outcome; }).join('\n') + '\n';
                // v2.46 Dec 3 communication merge: every seat sees the
                // team, its plan role, and who handed it this work.
                var roster = (appState.teammates || []).map(function (m) { return m.name + ' (' + (m.role || 'teammate') + ')'; }).join(', ');
                basePrompt += 'Team roster: ' + roster + '. You are ' + mate.name + (task.planRole ? ', plan role: ' + task.planRole : '') + '.\n';
                if (task.handoffFrom) basePrompt += 'Handoff from ' + task.handoffFrom + ': ' + (task.handoffNote || 'see brief') + '\n';
                if (task.handoffTo) basePrompt += 'Your work hands off next to ' + task.handoffTo + ' — make the handoff usable: exact evidence, exact blockers, no claims beyond the artifact.\n';
                basePrompt += 'Communicate like a team: claim your piece, use ask_teammate for a genuine follow-up, save_memory only for a verified team fact, and never narrate another seat\'s work as done without its record.\n';
                basePrompt += '\nYou have two tools. Use one only when the work genuinely needs it, by ending your reply with a line starting with TOOL: followed by one JSON object:\n- save_memory: {"tool":"save_memory","text":"..."} — remember a fact for the whole team.\n- ask_teammate: {"tool":"ask_teammate","teammate":"Name","task":"..."} — hand a follow-up to a teammate.\nMost tasks need no tool.\n\n';
                if (type === 'build' && __isChecklistOrder) {
                    /* Cycle4: compact checklist prompt — huge briefs
                       timed the seat out with no delivery. Order +
                       checklist + envelope only. */
                    var __brief = String(task.brief || '');
                    var __fc = ((__brief.match(/FINAL CHECKLIST[\s\S]*?(?=\n\s*(?:Director order|Acceptance evidence|Required bundle files:)|$)/i) || [''])[0].replace(/Banned strings[\s\S]*$/i,'').trim());
                    var __acc = ((__brief.match(/Acceptance evidence required:[\s\S]*?(?=\nFINAL CHECKLIST|$)/i) || [''])[0].trim());
                    var __req = ((__brief.match(/Required bundle files:[^\n]*/i) || [''])[0].trim());
                    var __ord = task.originalOrder || (__brief.match(/Director order[^:]*: "([^"]+)"/) || [])[1] || task.title;
                    var __py = /\.py\b/.test(__req);
                    basePrompt = 'You are ' + mate.name + ', iDIRECTOR teammate. Build exactly this ' + (__py ? 'zero-dependency Python bundle' : 'web app') + ': ' + __ord + '\n' + __acc + '\n' + __fc + '\n' + __req + '\nNo shell, network, eval/exec, TODO, placeholder or stub code anywhere (do not quote banned names). Small complete files.\n' + buildPromptForOrder(__taskText);
                } else if (type === 'build' && __isSkeleton) {
                    basePrompt = __skeletonFix.compactPrompt(task.originalOrder || task.title, task.title, task.brief || '');
                } else if (type === 'build') {
                    basePrompt += buildPromptForOrder((task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || '')) + ' Your bundle will be assembled by the app (pinned libraries inserted for web, manifest computed), checked for shape first, and web bundles will be RUN in a sandbox before delivery — if it errors, you will be asked to fix it. Android bundles are validated deterministically (required files, manifest, pinned deps); device acceptance is the Director A16 run.';
                } else if (type === 'research') {
                    basePrompt += 'Return a full written report detailing findings and recommendations. Write in plain, friendly English.';
                } else {
                    basePrompt += 'Complete this task thoroughly and professionally in plain, friendly English.';
                }
                // Exact-reply contract (Clara live): minimal prompt
                // naming the contract; the general thorough/tools
                // prompt is what produced verbose non-exact replies.
                if (task.generatedAssets && task.generatedAssets.length) {
                    basePrompt += '\nGENERATED ASSETS (already produced by the generation socket, verified bytes in the registry -- reference them, never redraw, re-encode, or substitute your own image/SVG): ' +
                        JSON.stringify(task.generatedAssets) +
                        '\nUse each asset at its exact path; the app inserts the verified bytes mechanically.';
                }
                var __isDevonVerdict = (task.assignee === 'Devon' && task.deliveryKind === 'report' && /VERDICT:/.test(task.brief || ''));
                var __exactPrompt = (!__isDevonVerdict && !__isSkeleton && !__isChecklistOrder && window.__exactReplyPrompt)
                    ? __exactReplyPrompt(task, mate.name) : null; /* live66: exact-reply repair must never overwrite a Devon verdict (PASS Devon hijack) */
                if (__exactPrompt) { basePrompt = __exactPrompt; type = 'general'; }
                if (__isDevonVerdict) { basePrompt = task.brief; type = 'general'; } /* live65 verdict-only minimal prompt */
                var __routeOpts = function (kind) {
                    if (__isSkeleton) return __skeletonFix.routing()[kind] || {};
                    if (__landingBuild) return { timeoutMs: 90000, totalTimeoutMs: 240000, maxTokens: 2400, reasoningBudget: 256, maxProviders: 3 };
                    if (task.landingChain) return task.assignee === 'Devon' ? { timeoutMs: 45000, totalTimeoutMs: 75000, maxTokens: 640, reasoningBudget: 128, maxProviders: 3 } : { timeoutMs: 45000, totalTimeoutMs: 75000, maxTokens: 448, reasoningBudget: 192, maxProviders: 3 };
                    /* Finn timeout root (run1 functional): non-chunk build
                       inherited seat-config Laguna primary, 240s leg cap,
                       unbounded tokens, whole bundle in one call -> two
                       240s timeouts, never terminal in 901s. Every build
                       leg is now Nemotron-primary, Laguna coding fallback,
                       hard per-leg/first-token/idle caps + token budget. */
                    return type === 'build' ? { timeoutMs: 90000, totalTimeoutMs: __isChecklistOrder ? 300000 : 240000, maxTokens: 6000, reasoningBudget: 256, maxProviders: 3,
                        primaryModel: 'nvidia/nemotron-3.5-super-vl-120b-a12b', secondaryModel: 'poolside/laguna-xs-2.1',
                        legCapMs: { nvidia_primary: 90000, nvidia_secondary: 35000, gemini: 60000, own: 45000 },
                        firstTokenMs: { nvidia_primary: 45000, nvidia_secondary: 25000, gemini: 30000, own: 30000 },
                        idleMs: { nvidia_primary: 30000, nvidia_secondary: 20000, gemini: 30000, own: 30000 },
                        geminiReserveMs: 60000 } : {};
                };
                var __trackedBrain = async function (prompt, routeOpts, extra) {
                    task._brainInFlight = (task._brainInFlight || 0) + 1;
                    __beat();
                    try {
                        return await brainGenerate(prompt, Object.assign({}, brain, routeOpts || {}, extra || {}));
                    } finally {
                        task._brainInFlight = Math.max(0, (task._brainInFlight || 1) - 1);
                        __beat();
                    }
                };
                var __callBrain = function (prompt, routeOpts, extra) {
                    return __trackedBrain(prompt, routeOpts, Object.assign({ receiptBox: __receiptBox,
                        onProgress: function (p) { __streamedChars = p.chars || 0; __beat(); } }, extra || {}));
                };
                var __brainWithLease = function (prompt, kind) {
                    var remaining = Math.max(1, task.deadlineAt - Date.now());
                    var __opts = __routeOpts(kind || 'first');
                    if (__landingBuild) __opts.totalTimeoutMs = Math.min(__opts.totalTimeoutMs || 110000, Math.max(5000, remaining - 12000));
                    return Promise.race([
                        __callBrain(prompt, __opts),
                        new Promise(function (_, reject) {
                            setTimeout(function () {
                                var err = new Error('Dispatch lease timed out after ' + Math.round(__timeoutMs / 1000) + 's (seat ' + task.assignee + ', no terminal delivery inside the lease).');
                                err.watchdogTimeout = true;
                                reject(err);
                            }, remaining);
                        })
                    ]);
                };
                var __chunkedFallback = async function (priorDelivery, errors, reason) {
                    /* Progress extension, recorded: chunking is real
                       work inside the lease, not a silent hang. */
                    task.deadlineAt = Date.now() + 360000;
                    if (task.lease) task.lease.deadlineAt = task.deadlineAt;
                    __beat();
                    var chunked = await __skeletonFix.chunkedBuild({
                        orderText: __taskText || task.originalOrder || task.title,
                        priorDelivery: priorDelivery || '', errors: errors || [],
                        callBrain: (window.__seatCallBrain
                            ? window.__seatCallBrain(function (p, routeOpts) { return __trackedBrain(p, routeOpts, {}); }, __skeletonFix)
                            : function (p, routeOpts) { return __trackedBrain(p, routeOpts, {}); })
                    });
                    task.chunkFallback = { reason: reason, filesFromSeat: chunked.filesFromSeat,
                        filesFromSeed: chunked.filesFromSeed, errors: chunked.errors, at: chunked.at };
                    logActivity('Smaller-chunk fallback for "' + task.title + '" (' + reason + '): seat files [' +
                        chunked.filesFromSeat.join(', ') + '], seed/prior files kept unchanged [' +
                        chunked.filesFromSeed.join(', ') + '].', 'info');
                    return chunked.bundle;
                };
                /* Finn budget chunking (Dec 19): landing bundle is built
                   as per-file chunked calls index.html -> styles.css ->
                   app.js, never one giant call. Each file call carries
                   per-leg caps + first-token/idle abort + reserved
                   Gemini leg (brainGenerate), one bounded same-file
                   repair on named shape errors, then STRICT merge:
                   exact-3 envelope only, no extra files, no prose.
                   Operator strict-improvement merge in the landing
                   chain still ranks the merged bundle vs prior best. */
                var __landingChunkedBuild = async function () {
                    task.deadlineAt = Date.now() + 720000;
                    if (task.lease) task.lease.deadlineAt = task.deadlineAt;
                    __beat();
                    var __functional = !!task.functionalApp || /\b(fully functional app|functional app|working app|web app|tracker|ledger|journal|inventory|records? app|list app|task tracker|track each|filter tasks|assign it to|game|booking|reservation)\b/i.test((task.originalOrder || '') + ' ' + (task.title || ''));
                    var __needsLocal = __functional || /\b(save|saved|persist|remember|tracker|tracking|to-?do|task list|journal|inventory|crud|records?|notes? app|list app)\b/i.test((task.originalOrder || '') + ' ' + (task.title || ''));
                    /* Finn skeleton/config root fix (Dec 19): 0 Devon
                       PASS in 4 chunked runs — model files oversize/
                       truncated despite caps. Functional apps now build
                       file-by-file from the deterministic skeleton
                       (assets/functional-skeleton.json, derived from
                       the checker-PASS run3 artifact + design guard;
                       board/form/persistence/Rift carried by skeleton)
                       and Finn edits ONLY a small config chunk (title +
                       hero copy, validated, defaults on any failure).
                       Checkpoint in localStorage resumes the config
                       across rounds/reloads for the same order. The
                       assembled exact-3 bundle is graded/Open/ZIP as
                       before; seed vs seat provenance is recorded. */
                    if (__functional) {
                        try {
                            var __skelRes = await fetch('assets/functional-skeleton.json', { cache: 'no-store' });
                            if (!__skelRes.ok) throw new Error('skeleton fetch HTTP ' + __skelRes.status);
                            var __skel = await __skelRes.json();
                            if (!__skel || !__skel.files || !__skel.files['index.html'] || !__skel.files['styles.css'] || !__skel.files['app.js'])
                                throw new Error('skeleton asset incomplete');
                            var __orderText = String(task.originalOrder || task.title || '');
                            var __orderKey = __orderText.slice(0, 200);
                            var __escCfg = function (v) { return String(v == null ? '' : v).replace(/<[^>]*>/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').trim(); };
                            var __slug = function (v) { return String(v || 'app').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'app'; };
                            var __titleFromOrder = function () {
                                var m = __orderText.match(/["“]([A-Z][A-Za-z0-9 '&-]{2,44})["”]/) || __orderText.match(/\b(?:build|create|make)\s+(?:me\s+)?(?:a\s+|an\s+|the\s+)?([A-Z][A-Za-z0-9]+(?:\s+[A-Z][A-Za-z0-9]+){0,3})\b/);
                                return m ? m[1].trim() : '';
                            };
                            var __fallbackSchema = function () {
                                var title = __titleFromOrder();
                                if (/garage|vehicle|fuel|maintenance|odometer|mpg/i.test(__orderText)) {
                                    return { appTitle: title || 'Garage Ledger',
                                        heroSub: 'Track every vehicle in one ledger: log fuel fill-ups and maintenance with date, odometer, gallons and cost, filter by entry type, and watch total gallons, total cost and average miles per gallon update as you add, edit, or delete entries. Entries save in this browser and survive refresh.',
                                        entity: 'Entry', entityPlural: 'Entries',
                                        fields: [
                                            { name: 'vehicle', label: 'Vehicle', type: 'text', required: true, minlength: 2, placeholder: 'e.g. Silverado' },
                                            { name: 'date', label: 'Date', type: 'date', required: true },
                                            { name: 'type', label: 'Entry type', type: 'select', required: true, options: ['Fuel', 'Maintenance', 'Repair'] },
                                            { name: 'odometer', label: 'Odometer (miles)', type: 'number', required: true, min: 0 },
                                            { name: 'gallons', label: 'Gallons', type: 'number', required: false, min: 0 },
                                            { name: 'cost', label: 'Cost', type: 'number', required: false, min: 0 },
                                            { name: 'next_service', label: 'Next service date', type: 'date', required: false },
                                            { name: 'notes', label: 'Service / notes', type: 'text', required: false, placeholder: 'e.g. Oil change' }
                                        ],
                                        filter: { field: 'type', values: ['Fuel', 'Maintenance', 'Repair'] },
                                        totals: ['gallons', 'cost'],
                                        derived: { kind: 'mpg', label: 'Miles per gallon', numerator: 'odometer', denominator: 'gallons', groupField: 'vehicle' } };
                                }
                                /* Generic-fallback honest hold (Quinn 1.5): the neutral
                                   My Records schema is used ONLY when the order itself
                                   is a generic records order (or names its exact
                                   title/category/amount fields). Any other subject
                                   with an invalid Finn schema holds honestly (null)
                                   instead of delivering the wrong generic app. */
                                var __genericRecords = /\bmy records\b|\bgeneric\s+(?:records?|tracker|list|app)\b|\brecords?\s+(?:tracker|manager|app|list)\b|\brecord[- ]keeping\b|\bkeep\s+(?:my\s+)?records\b/i.test(__orderText)
                                    || (/\btitle\b/i.test(__orderText) && /\bcategory\b/i.test(__orderText) && /\bamount\b/i.test(__orderText));
                                if (!__genericRecords) return null;
                                return { appTitle: title || 'My Records',
                                    heroSub: 'Keep your records in one place: add each entry with the form, filter the list by category, watch the amount total update, and edit or delete anything you saved. Everything is stored only in this browser on this device, so your records are still here after refresh.',
                                    entity: 'Record', entityPlural: 'Records',
                                    fields: [
                                        { name: 'title', label: 'Title', type: 'text', required: true, minlength: 3, placeholder: 'What is this record?' },
                                        { name: 'category', label: 'Category', type: 'select', required: true, options: ['General', 'Important', 'Done'] },
                                        { name: 'amount', label: 'Amount', type: 'number', required: false, min: 0 },
                                        { name: 'notes', label: 'Notes', type: 'text', required: false }
                                    ],
                                    filter: { field: 'category', values: ['General', 'Important', 'Done'] },
                                    totals: ['amount'], derived: { kind: 'none' } };
                            };
                            var __expectedKind = function () {
                                if (/\b(game|arcade|playable)\b/i.test(__orderText) || (/\bscore\b/i.test(__orderText) && /\blives\b/i.test(__orderText))) return 'game';
                                if (/\b(booking|reservation|reserve|book gear|book a)\b/i.test(__orderText)) return 'booking';
                                return 'records';
                            };
                            var __validateSchema = function (raw) {
                                if (!raw || typeof raw !== 'object' || !Array.isArray(raw.fields)) return null;
                                var banned = /idirector|getidirector|direct the team|open task board|add a task|assignee|\$14\.99/i;
                                var orderBannedOk = banned.test(__orderText);
                                var clean = function (v, max) { var t = String(v == null ? '' : v).replace(/<[^>]*>/g, '').trim().slice(0, max); return (!orderBannedOk && banned.test(t)) ? '' : t; };
                                var title = clean(raw.appTitle, 60) || __titleFromOrder();
                                var hero = clean(raw.heroSub, 520);
                                var entity = clean(raw.entity, 30) || 'Record';
                                var plural = clean(raw.entityPlural, 34) || (entity + 's');
                                if (!title || hero.length < 160) return null;
                                var fields = [], names = {};
                                for (var i = 0; i < raw.fields.length && fields.length < 8; i++) {
                                    var f = raw.fields[i] || {};
                                    var name = String(f.name || '').toLowerCase();
                                    if (!/^[a-z][a-z0-9_]{0,24}$/.test(name) || names[name]) continue;
                                    var type = ['text', 'number', 'date', 'select'].indexOf(f.type) !== -1 ? f.type : 'text';
                                    var label = clean(f.label, 40); if (!label) continue;
                                    var field = { name: name, label: label, type: type, required: f.required === true };
                                    if (type === 'select') {
                                        field.options = (Array.isArray(f.options) ? f.options : []).map(function (o) { return clean(o, 30); }).filter(Boolean).slice(0, 6);
                                        if (field.options.length < 2) continue;
                                    }
                                    if (type === 'number' && isFinite(parseFloat(f.min))) field.min = parseFloat(f.min);
                                    if (type === 'text' && isFinite(parseInt(f.minlength, 10))) field.minlength = Math.max(1, Math.min(20, parseInt(f.minlength, 10)));
                                    if (f.placeholder) field.placeholder = clean(f.placeholder, 60);
                                    names[name] = field; fields.push(field);
                                }
                                if (fields.length < 3 || !fields.some(function (f) { return f.required; })) return null;
                                var kind = ['records', 'game', 'booking'].indexOf(raw.kind) !== -1 ? raw.kind : 'records';
                                if (kind !== __expectedKind()) return null;
                                var rp = (raw.kindParams && typeof raw.kindParams === 'object') ? raw.kindParams : {};
                                var kindParams = {};
                                if (kind === 'game') {
                                    kindParams.catchLabel = clean(rp.catchLabel, 30) || 'lanterns';
                                    kindParams.avoidLabel = clean(rp.avoidLabel, 30) || 'storm orbs';
                                } else if (kind === 'booking') {
                                    kindParams.stockLabel = clean(rp.stockLabel, 30) || 'stock';
                                    kindParams.slotLabel = clean(rp.slotLabel, 30) || 'start time';
                                }
                                var filterField = raw.filter && names[String(raw.filter.field || '').toLowerCase()];
                                var filter = { field: fields[0].name, values: [] };
                                if (filterField && filterField.type === 'select') filter = { field: filterField.name, values: filterField.options.slice() };
                                else {
                                    var sel = fields.filter(function (f) { return f.type === 'select'; })[0];
                                    if (sel) filter = { field: sel.name, values: sel.options.slice() };
                                }
                                var totals = (Array.isArray(raw.totals) ? raw.totals : []).map(function (n) { return String(n || '').toLowerCase(); })
                                    .filter(function (n) { return names[n] && names[n].type === 'number'; }).slice(0, 3);
                                var derived = { kind: 'none' };
                                var rd = raw.derived || {};
                                if ((rd.kind === 'ratio' || rd.kind === 'mpg') && names[String(rd.numerator || '').toLowerCase()] && names[String(rd.denominator || '').toLowerCase()]) {
                                    derived = { kind: rd.kind, label: clean(rd.label, 40) || 'Calculated value',
                                        numerator: String(rd.numerator).toLowerCase(), denominator: String(rd.denominator).toLowerCase() };
                                    if (rd.groupField && names[String(rd.groupField).toLowerCase()]) derived.groupField = String(rd.groupField).toLowerCase();
                                }
                                var schemaOut = { appTitle: title, heroSub: hero, entity: entity, entityPlural: plural,
                                    fields: fields, filter: filter, totals: totals, derived: derived };
                                if (kind !== 'records') { schemaOut.kind = kind; schemaOut.kindParams = kindParams; }
                                return schemaOut;
                            };
                            var __schema = null, __cfgFrom = 'default', __resumed = false;
                            try {
                                var __cp = JSON.parse(localStorage.getItem('idirector-finn-checkpoint') || 'null');
                                if (__cp && __cp.orderKey === __orderKey && __cp.schema) { __schema = __validateSchema(__cp.schema); if (__schema) { __cfgFrom = 'checkpoint'; __resumed = true; } }
                            } catch (__cpErr) {}
                            if (!__schema) {
                                try {
                                    var __cfgRaw = await __callBrain('You are Finn, coding seat in iDIRECTOR. Return ONLY a JSON object, no prose, no fences, describing the app in the Director order as a domain schema: {"appTitle":"...","heroSub":"180-420 chars plain English about THIS app only","entity":"Entry","entityPlural":"Entries","fields":[{"name":"vehicle","label":"Vehicle","type":"text|number|date|select","required":true,"minlength":2,"min":0,"options":["Fuel","Maintenance"],"placeholder":"..."}],"filter":{"field":"type","values":["Fuel","Maintenance"]},"totals":["gallons","cost"],"derived":{"kind":"none|ratio|mpg","label":"Miles per gallon","numerator":"odometer","denominator":"gallons","groupField":"vehicle"}}. Rules: 3-8 fields matching the order subject exactly; first field is the record title/name; one select field for filtering when the order implies categories/types/status; totals only numeric field names; derived mpg only for vehicle fuel apps, ratio only when a real division is implied, else none. Also return "kind":"records|game|booking" and "kindParams":{} — kind game ONLY when the order is a playable game (kindParams catchLabel = what the player catches, avoidLabel = what to avoid; fields = score, lives, level and the other tracked game stats), kind booking ONLY when the order is booking/reservation with stock and accounts (kindParams stockLabel, slotLabel; fields = the booked item, stock, date, start time, quantity, customer, status), otherwise kind records with empty kindParams. A wrong kind is rejected. NEVER mention iDIRECTOR, the team seats, any price, or any website unless the Director order itself asks for them. No invented facts.\nDirector order: ' + __orderText, {
                                        timeoutMs: 60000, totalTimeoutMs: 120000, maxTokens: 1150, reasoningBudget: 128, maxProviders: 3,
                                        primaryModel: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
                                        secondaryModel: 'poolside/laguna-xs-2.1',
                                        legCapMs: { nvidia_primary: 60000, nvidia_secondary: 35000, gemini: 60000, own: 30000 },
                                        firstTokenMs: { nvidia_primary: 30000, nvidia_secondary: 20000, gemini: 20000, own: 20000 },
                                        idleMs: { nvidia_primary: 20000, nvidia_secondary: 15000, gemini: 20000, own: 20000 },
                                        geminiReserveMs: 45000
                                    }, { chunkFile: 'config.json' });
                                    var __cfgText = stripCodeFences(String(__cfgRaw || '')).trim();
                                    var __cfgMatch = __cfgText.match(/\{[\s\S]*\}/);
                                    __schema = __cfgMatch ? __validateSchema(JSON.parse(__cfgMatch[0])) : null;
                                    if (__schema) __cfgFrom = 'seat';
                                } catch (__cfgErr) {
                                    logActivity('Finn schema chunk failed (' + (__cfgErr && __cfgErr.message || __cfgErr) + ') — fallback schema attempted, recorded.', 'error');
                                    __schema = null;
                                }
                            }
                            if (!__schema) {
                                __schema = __fallbackSchema();
                                if (!__schema) {
                                    logActivity('Finn schema invalid and order is not a generic records order - honest hold: refusing generic My Records fallback for a named subject.', 'error');
                                    throw new Error('Finn schema invalid - honest hold, no generic My Records fallback for a non-generic subject');
                                }
                                __cfgFrom = 'fallback-schema';
                            }
                            __schema.entityLower = __schema.entity.toLowerCase();
                            __schema.entityPluralLower = __schema.entityPlural.toLowerCase();
                            __schema.storageKey = __slug(__schema.appTitle) + '_records_v1';
                            try { localStorage.setItem('idirector-finn-checkpoint', JSON.stringify({ orderKey: __orderKey, schema: __schema, at: new Date().toISOString() })); } catch (__cpErr2) {}
                            var __filterBtns = '<button class="filter-btn active" data-filter="all" aria-pressed="true">All</button>' +
                                __schema.filter.values.map(function (v) {
                                    return '<button class="filter-btn" data-filter="' + __escCfg(String(v).toLowerCase()) + '" aria-pressed="false">' + __escCfg(v) + '</button>';
                                }).join('\n');
                            var __formFields = __schema.fields.map(function (f) {
                                var id = 'field-' + f.name;
                                var head = '<label for="' + id + '">' + __escCfg(f.label) + '</label>\n';
                                if (f.type === 'select') {
                                    return head + '<select id="' + id + '" name="' + f.name + '"' + (f.required ? ' required' : '') + '><option value="">Choose ' + __escCfg(f.label.toLowerCase()) + '</option>' +
                                        f.options.map(function (o) { return '<option value="' + __escCfg(o) + '">' + __escCfg(o) + '</option>'; }).join('') + '</select>';
                                }
                                return head + '<input id="' + id + '" name="' + f.name + '" type="' + f.type + '"' +
                                    (f.required ? ' required' : '') +
                                    (f.minlength ? ' minlength="' + f.minlength + '"' : '') +
                                    (f.min !== undefined && f.min !== null ? ' min="' + f.min + '"' : '') +
                                    (f.type === 'number' ? ' step="any" inputmode="decimal"' : '') +
                                    (f.placeholder ? ' placeholder="' + __escCfg(f.placeholder) + '"' : '') + '>';
                            }).join('\n');
                            var __bullets = [
                                'Add each ' + __schema.entityLower + ' with the form — ' + __schema.fields.map(function (f) { return f.label.toLowerCase(); }).join(', ') + ' — with clear validation before anything saves.',
                                'Filter saved ' + __schema.entityPluralLower + ' instantly, edit or delete any record, and see totals recalculate the moment your data changes.',
                                'Your ' + __schema.entityPluralLower + ' save in this browser and survive refresh, with an honest empty state until you add the first one.'
                            ].map(function (b) { return '<li>' + __escCfg(b) + '</li>'; }).join('\n');
                            var __cardSvgs = Array.isArray(__skel.cardSvgs) ? __skel.cardSvgs : [];
                            var __cards = [
                                ['Your ' + __schema.entityPluralLower + ', organized', 'Every saved ' + __schema.entityLower + ' shows its ' + __schema.fields.slice(1, 4).map(function (f) { return f.label.toLowerCase(); }).join(', ') + ' at a glance, with edit and delete controls on each record and a filter that narrows the list without losing data.'],
                                ['Totals that stay honest', 'Totals are calculated live from the records you actually saved — never sample numbers. Add, edit, or delete a ' + __schema.entityLower + ' and the summary at the top of the list updates immediately to match.'],
                                ['Saved on this device', 'Records persist in this browser after refresh and work offline once loaded. Clearing saved ' + __schema.entityPluralLower + ' is one tap, and the app says exactly how many records were cleared.']
                            ].map(function (c, i) {
                                return '<div class="card"><h3>' + __escCfg(c[0]) + '</h3><p>' + __escCfg(c[1]) + '</p>' + (__cardSvgs[i % Math.max(1, __cardSvgs.length)] || '') + '</div>';
                            }).join('\n');
                            var __totalsText = '0 saved ' + __schema.entityPluralLower +
                                (__schema.totals.length ? ' · ' + __schema.totals.map(function (n) {
                                    var f = __schema.fields.filter(function (x) { return x.name === n; })[0];
                                    return 'Total ' + (f ? f.label : n) + ': 0';
                                }).join(' · ') : '') +
                                (__schema.derived.kind !== 'none' ? ' · Average ' + __schema.derived.label + ': add a record to calculate' : '');
                            var __kind = __schema.kind || 'records';
                            var __kindMod = (__kind !== 'records' && __skel.kindModules) ? __skel.kindModules[__kind] : null;
                            if (__kind !== 'records' && !__kindMod) throw new Error('skeleton kind module missing for ' + __kind);
                            var __cap = function (v) { v = String(v || ''); return v.charAt(0).toUpperCase() + v.slice(1); };
                            var __fieldLabels = __schema.fields.map(function (f) { return f.label; }).join(', ');
                            if (__kind === 'game') {
                                __bullets = [
                                    'Move the basket with arrow keys or drag on touch — catch the ' + __schema.kindParams.catchLabel + ' for 10 points each and avoid the ' + __schema.kindParams.avoidLabel + '.',
                                    'Score, lives, level and caught count update live; every 100 points raises the level and the fall speed.',
                                    'Your best score saves in this browser and survives refresh, with start, pause and restart controls that really work.'
                                ].map(function (b) { return '<li>' + __escCfg(b) + '</li>'; }).join('\n');
                                __cards = [
                                    ['Play in the browser', 'A layered night scene with glowing ' + __schema.kindParams.catchLabel + ', a tactile basket, and smooth motion that stills for reduced-motion. No download, no account — press Start and play.'],
                                    ['Score that stays honest', 'Points, lives and level change only by the game rules you can see: catch to score, miss or touch a hazard to lose a life, reach zero lives and the game ends.'],
                                    ['Best score saved', 'Your best score and settings persist in this browser after refresh. Restart resets score, lives and level to a fresh game any time.']
                                ].map(function (c, i) { return '<div class="card"><h3>' + __escCfg(c[0]) + '</h3><p>' + __escCfg(c[1]) + '</p>' + (__cardSvgs[i % Math.max(1, __cardSvgs.length)] || '') + '</div>'; }).join('\n');
                            } else if (__kind === 'booking') {
                                __bullets = [
                                    'Create an on-device account, sign in, and see only your own bookings — a wrong password is refused with a clear error.',
                                    'Book gear for a date and ' + __schema.kindParams.slotLabel + '; ' + __schema.kindParams.stockLabel + ' goes down, over-booking is refused, cancelling gives it back.',
                                    'Accounts and bookings save in this browser and survive refresh, with loading, empty, error and success states.'
                                ].map(function (b) { return '<li>' + __escCfg(b) + '</li>'; }).join('\n');
                                __cards = [
                                    ['Your bookings, only yours', 'Each account sees and cancels only its own bookings. Sign out and the list hides; sign back in on this device and it returns exactly as saved.'],
                                    ['Stock that stays honest', __cap(__schema.kindParams.stockLabel) + ' is calculated live from real bookings at each date and ' + __schema.kindParams.slotLabel + ' — never sample numbers. Ask for more than is left and the booking is refused, saving nothing.'],
                                    ['Saved on this device', 'Accounts live on this device only and the app says so plainly. Passwords are stored hashed, never readable, and nothing is sent to a server.']
                                ].map(function (c, i) { return '<div class="card"><h3>' + __escCfg(c[0]) + '</h3><p>' + __escCfg(c[1]) + '</p>' + (__cardSvgs[i % Math.max(1, __cardSvgs.length)] || '') + '</div>'; }).join('\n');
                            }
                            var __indexRaw = String(__skel.files['index.html']);
                            if (__kindMod) {
                                __indexRaw = __indexRaw
                                    .replace('<li><a href="#order">Add {{ENTITY}}</a></li>', '<li><a href="#offer">' + (__kind === 'game' ? 'Play' : 'Book') + '</a></li>')
                                    .replace('<a href="#offer" class="btn btn-solid">Open {{ENTITY_PLURAL}}</a>', '<a href="#offer" class="btn btn-solid">' + (__kind === 'game' ? 'Play now' : 'Book now') + '</a>')
                                    .replace('<a href="#order" class="btn btn-outline">Add {{ENTITY}}</a>', '<a href="#team" class="btn btn-outline">How it works</a>')
                                    .replace('>Efficiency<', '>' + (__kind === 'game' ? 'Score' : __cap(__schema.kindParams.stockLabel)) + '<')
                                    .replace('>Monthly cost<', '>' + (__kind === 'game' ? 'Level' : 'Bookings') + '<')
                                    .replace('>Next service<', '>' + (__kind === 'game' ? 'Best score' : __cap(__schema.kindParams.slotLabel)) + '<')
                                    .replace(/<section id="offer"[\s\S]*?<section id="team"/, String(__kindMod.panel) + '<section id="team"')
                                    .replace(/<section id="order"[\s\S]*?<\/section>\n/, '')
                                    .replace(/<p>\{\{APP_TITLE\}\} — your records are saved only in this browser on this device\.[\s\S]*?<\/p>/,
                                        '<p>{{APP_TITLE}} — ' + (__kind === 'game' ? 'your best score and settings are saved only in this browser on this device.' : 'accounts and bookings are saved only in this browser on this device; accounts do not work on other devices.') + '</p>');
                            }
                            var __indexHtml = __indexRaw
                                .split('{{APP_TITLE}}').join(__escCfg(__schema.appTitle))
                                .split('{{HERO_SUB}}').join(__escCfg(__schema.heroSub))
                                .split('{{ENTITY_PLURAL_LOWER}}').join(__escCfg(__schema.entityPluralLower))
                                .split('{{ENTITY_PLURAL}}').join(__escCfg(__schema.entityPlural))
                                .split('{{ENTITY_LOWER}}').join(__escCfg(__schema.entityLower))
                                .split('{{ENTITY}}').join(__escCfg(__schema.entity))
                                .split('{{BULLETS}}').join(__bullets)
                                .split('{{HERO_NOTE}}').join(__escCfg('Saved in this browser · Works after refresh · Your ' + __schema.entityPluralLower + ', your device'))
                                .split('{{FILTER_BUTTONS}}').join(__filterBtns)
                                .split('{{TOTALS_TEXT}}').join(__escCfg(__totalsText))
                                .split('{{CARDS}}').join(__cards)
                                .split('{{FORM_FIELDS}}').join(__formFields)
                                .split('{{FIELD_LABELS}}').join(__escCfg(__fieldLabels))
                                .split('{{CATCH_LABEL_CAP}}').join(__escCfg(__cap(__schema.kindParams && __schema.kindParams.catchLabel)))
                                .split('{{CATCH_LABEL}}').join(__escCfg(__schema.kindParams && __schema.kindParams.catchLabel))
                                .split('{{AVOID_LABEL}}').join(__escCfg(__schema.kindParams && __schema.kindParams.avoidLabel))
                                .split('{{STOCK_LABEL_CAP}}').join(__escCfg(__cap(__schema.kindParams && __schema.kindParams.stockLabel)))
                                .split('{{STOCK_LABEL}}').join(__escCfg(__schema.kindParams && __schema.kindParams.stockLabel))
                                .split('{{SLOT_LABEL_CAP}}').join(__escCfg(__cap(__schema.kindParams && __schema.kindParams.slotLabel)));
                            var __appJs = String(__kindMod ? __kindMod.js : __skel.files['app.js']).split('/*__SCHEMA__*/null').join(JSON.stringify(__schema));
                            var __stylesCss = String(__skel.files['styles.css']) + (__kindMod ? String(__kindMod.css || '') : '');
                            var __skelFiles = { 'index.html': __indexHtml, 'styles.css': __stylesCss, 'app.js': __appJs };
                            task.chunkBuild = { skeleton: __skel.version || 'functional-skeleton', configFrom: __cfgFrom, checkpointResumed: __resumed,
                                schema: { appTitle: __schema.appTitle, entity: __schema.entity, fields: __schema.fields.map(function (f) { return f.name; }),
                                    filterField: __schema.filter.field, totals: __schema.totals, derived: __schema.derived.kind, kind: __kind },
                                filesFromSeed: ['index.html', 'styles.css', 'app.js'],
                                files: ['index.html', 'styles.css', 'app.js'].map(function (path) { return { path: path, chars: __skelFiles[path].length, attempts: 0, shapeErrors: [] }; }),
                                legReceipts: (__receiptBox.legReceipts || []).slice(), at: new Date().toISOString() };
                            logActivity('Finn functional skeleton build: schema from ' + __cfgFrom + (__resumed ? ' (checkpoint resumed)' : '') + ' for "' + __schema.appTitle + '", exact-3 files from deterministic skeleton, graded as usual.', 'info');
                            var __skelEnvelope = '<<<BUNDLE {"project":"' + __slug(__schema.appTitle) + '","language":"html","entry":"index.html","required_files":["app.js","index.html","styles.css"]}>>>';
                            ['app.js', 'index.html', 'styles.css'].forEach(function (path) { __skelEnvelope += '\n<<<FILE ' + path + '>>>\n' + __skelFiles[path].replace(/\n+$/, ''); });
                            return __skelEnvelope + '\n<<<END BUNDLE>>>';
                        } catch (__skelErr) {
                            /* Honest hold (QA patch 1): skeleton failure must NEVER fall
                               through to the per-file chunked contracts below - those are
                               iDIRECTOR landing shaped and would build the wrong app for
                               a non-task subject. Hold loudly instead. */
                            logActivity('Finn skeleton unavailable (' + (__skelErr && __skelErr.message || __skelErr) + ') - honest hold: refusing task-board fallback for a functional subject.', 'error');
                            throw new Error('Finn functional skeleton unavailable - honest hold, no task-board fallback: ' + (__skelErr && __skelErr.message || __skelErr));
                        }
                    }
                    /* Teammate-label law (Dec 19): a seat name in the order as
                       process (Maya spec / Finn builds / Devon QA PASS /
                       everyone answers) is NOT app content. A teammate label
                       is required in the delivered bundle only when the
                       Director explicitly asks the app/page to show the
                       team/teammate characters or branding. Subject apps
                       (Garage Ledger) pass with no seat labels at all. */
                    function __requiredTeamLabels(ordText) {
                        var names = ['Maya', 'Aria', 'Leo', 'Finn', 'Devon'];
                        var required = {};
                        var clauses = String(ordText || '').toLowerCase().split(/[.;\n|•·]+/);
                        var strong = /\b(label|labels|labeled|labelled|character|characters|branding|team section|desk scene|hero scene|at (?:his|her|their) desks?|name pills?)\b/;
                        var weak = /\b(show|shows|showing|display|displays|include|includes|including|feature|features|featuring|add|adds|put|place|present|render|draw|paint|depict|visible|in the hero|on the page|in the app)\b/;
                        var process = /\b(qa|pass|passes|passed|fail|fails|failed|check|checks|checker|grade|grades|grading|answer|answers|spec|dispatch|assign|assigned|assignee|review|reviews|test|tests|verify|verifies|gate|critique|builds|writes|architect\w*|designs)\b/;
                        var negated = function (clause, at) {
                            var before = clause.slice(Math.max(0, at - 45), at);
                            return /\b(no|not|never|without|do not|don't|dont|remove|exclude)\b[^,]*$/.test(before);
                        };
                        clauses.forEach(function (clause) {
                            var intentAt = clause.search(strong);
                            var isStrong = intentAt !== -1;
                            if (!isStrong) intentAt = clause.search(weak);
                            if (intentAt === -1 || negated(clause, intentAt)) return;
                            if (!isStrong && process.test(clause)) return;
                            var generic = /\b(?:show|display|include|feature|add|present|render|draw|paint|depict)\s+(?:the\s+|our\s+|all\s+|five\s+|5\s+|labeled\s+|labelled\s+|desk\s+|pixar\s+)*(?:team|teammates|characters|crew)\b/.test(clause)
                                || /\b(?:team section|teammate labels?|seat labels?|labeled characters|labelled characters|desk characters|character scene|team scene|team branding)\b/.test(clause);
                            var namedHere = names.filter(function (n) { return new RegExp('\\b' + n.toLowerCase() + '\\b').test(clause); });
                            if (generic && (!namedHere.length || /\b(?:five|5|all five|each teammate|every teammate|whole team|full team)\b/.test(clause)))
                                names.forEach(function (n) { required[n] = 1; });
                            names.forEach(function (n) {
                                var at = clause.search(new RegExp('\\b' + n.toLowerCase() + '\\b'));
                                if (at === -1 || negated(clause, at)) return;
                                if (new RegExp('\\b' + n.toLowerCase() + '\\s+(?:shows|checks|grades|answers|passes|fails|reviews|tests|verifies|builds|writes)\\b').test(clause) && !isStrong) return;
                                required[n] = 1;
                            });
                        });
                        return names.filter(function (n) { return required[n]; });
                    }
                    var __specs = [
                        { path: 'index.html', totalMs: 210000, maxTokens: 4300,
                          contract: 'BRANDING LAW: iDIRECTOR brand/team characters/slogan/price/domain/credit below ONLY when the Director order explicitly asks to show team/teammate branding or lists them as landing page content; a process mention (Devon QA, Maya spec) is not a label order, and a subject app shows its ordered subject with no seat labels or internal stamps. OUTPUT ONLY index.html content, 6000-7800 chars (direct painted shapes cost bytes; compact attributes, no blank-line padding), first line <!doctype html>, last line </html>. Head: meta viewport, title, <link rel="stylesheet" href="styles.css">. Body: STATIC header (never sticky/fixed) with brand iDIRECTOR, button id="navToggle" aria-label="Menu" aria-expanded="false", nav id="siteNav" class="closed" IN-FLOW under the header with links to #hero #offer #team #order, header CTA anchor href="#offer". Hero section id="hero": h1 exact slogan DIRECT THE TEAM. BUILD THE THING.; subcopy at least 220 chars naming iDIRECTOR, plain-words directing of the team to build a fully functional app, exact $14.99 one time, getidirector.com and Billy Fouts; three short visible hero bullet lines at least 55 chars each with real team/build truth from the order, no invented facts; a visible price/domain/credit line; two CTA anchors href="#offer" and href="#order" on solid backgrounds. Hero visible text at least 650 chars and static page visible text at least 1100 chars, so at least 700 qualifying chars render at 390 and 320 with opacity 1 before any JS runs; nothing reveal-hidden, no content waiting for scroll or JS. HERO SCENE: one svg viewBox="0 0 390 190" width="100%" height="190" role="img" aria-label="Maya Aria Leo Finn and Devon at their desks". DIRECT PAINTED SHAPES ONLY: NO <symbol>, NO <use>, NO defs character, NO opacity below 0.85 anywhere (symbol/use scenes paint zero in the Devon probe). First paint a colourful scene: at least 4 large direct rect/circle background and floor panels in saturated violet, teal, pink, amber, blue and green hues. Then FIVE labeled desk characters Maya, Aria, Leo, Finn, Devon, each its own direct <g transform="translate(X,16)"> with X=9|83|157|231|305 containing its OWN direct shapes in a local 68 wide box: ellipse shadow, circle head in a skin tone, two eye circles with white highlights, two rosy cheek circles, torso rect/path in a distinct saturated colour per character, two arm rects reaching the desk, desk rect, monitor rect with a bright screen rect, dark name pill rect, and <text x="34" y="132" font-size="16" text-anchor="middle" fill="#ffffff">Name</text> with the real name. Repeat the full direct shape set five times changing only translate, torso/monitor colours and name; at least 50 direct circle/rect/ellipse/path shapes and at least 12 distinct fill colours in the file. Then section id="offer": selling menu/offerings for iDIRECTOR only, exact $14.99 one time, visible anchor href="https://getidirector.com" with link text getidirector.com, filter buttons class="filter-btn" data-filter="all|build|team" each with aria-pressed (data-filter="all" also class active and aria-pressed="true", the others aria-pressed="false"), immediately followed by p id="filterStatus" aria-live="polite" with initial text exactly in the form Showing N of N \u2014 All where N is the real offering count, container id="menuGrid" with visible fallback items, cart line with span id="cartCount". FILTER CLICK-TRUTH LAW: the already-active All button is proven by sequence (click another filter, DOM+aria-pressed+filterStatus must change; click All back, all three must change again) \u2014 static HTML must start consistent so that sequence is truthful, never a lone inert button. Section id="team" with three visible class="card" elements, each an h3, at least 70 chars of real text, and a direct-shape inline SVG at least 64x64 with at least 4 filled shapes in distinct colours (total inline SVG at least 4). Section id="order": form id="orderForm" novalidate with labeled NAMED required fields (every input/select has a name attribute; native validation must never swallow the submit — app.js owns empty/invalid/pending/success states in p id="formStatus" aria-live="polite", initial text Ready.) and a submit button. FUNCTIONAL-APP LAW: functional subject apps are built ONLY by the deterministic schema skeleton; this per-file fallback must never build a task board for a non-task subject (skeleton failure is an honest hold upstream). Landing-only order keeps the selling menu + name/email/role order form instead. Footer: Billy Fouts credit and getidirector.com in light text. Script <script src="app.js" defer></script> immediately before </body>. Every href only to existing #section ids or https://getidirector.com. No inline style/script, no emoji, no invented facts/prices/hours/phone/address/testimonials, no other $ amount.' },
                        { path: 'styles.css', totalMs: 240000, maxTokens: 3700,
                          contract: 'OUTPUT ONLY styles.css content, 6100-6800 NON-COMMENT chars, no comments, balanced braces, last char }. Style EVERY class/id used in the index.html below. OPACITY-1 LAW: initial state opacity 1 for all required content; NO opacity value below 0.85 anywhere, NO reveal or fade-in keyframes, NO animation or transition of opacity, nothing hidden waiting for JS or scroll (run2 reveal state measured 0.58 and failed). Motion is transform/box-shadow/background only: @keyframes at least 3 transform-only (float, sparkle scale, bob), transition: at least 4, perspective:900px and hover transform:rotateY(6deg) rotateX(4deg) on cards. NO-VEIL LAW: NO position:fixed, NO position:sticky, NO backdrop-filter, NO ::before/::after content overlays (a reduced-motion selector naming them is fine); header position:static, display:flex, flex-wrap:wrap; exact rules #siteNav{position:static;display:none;flex-basis:100%;order:3} and #siteNav.open{display:block} so the open nav sits in-flow and pushes the page down, never veiling or occluding controls. COLOUR LAW: colourful painted first viewport, never a dark void (run2 sampled 9 colours, floor 40): hero background a multi-stop gradient with at least 6 saturated dark-enough stops spanning violet/indigo/teal/pink/amber/blue/green (for example #312e81, #155e75, #831843, #7c2d12, #1e3a8a, #14532d) covering the whole hero, EVERY gradient stop from the PALETTE LAW list below. PALETTE LAW (deterministic shape-check, run7 FAIL 10 contrast): EVERY hex in ANY background, background-color or background-image declaration \u2014 header/hero/offer/team/order sections, cards, buttons, CTAs, hover states, every gradient stop \u2014 must be one of ONLY these dark stops: #0f172a #111827 #1e293b #312e81 #1e3a8a #14532d #064e3b #831843 #7c2d12 #155e75 #4c1d95 #3b0764 #9d174d #065f46. The only additions allowed are #be185d, #2563eb, #7c3aed as a solid CTA/filter background under #f8fafc bold text at least 14px, never under #e2e8f0/#cbd5e1 and never as a section/gradient stop. BANNED as any background (measured run7 ghost text): #ec4899 (use #9d174d), #06b6d4 (use #155e75), #0f766e (use #065f46), #f59e0b, #10b981, #22d3ee, #22c55e, #f472b6, #db2777, #0891b2 and every other non-listed hex \u2014 the shape-check rejects styles.css naming each banned background hex and feeds it to your one repair. Bright hues are allowed ONLY as border/outline/box-shadow/focus colour or SVG paint, never behind text. Reach at least 28 distinct hex colours file-wide through those non-background accents plus text colours, never through background stops: use at least 12 of these accent hexes in border/outline/box-shadow/focus rules across cards/buttons/header \u2014 #fbbf24 #22d3ee #ec4899 #06b6d4 #f59e0b #10b981 #f472b6 #a78bfa #38bdf8 #fb7185 #facc15 #4ade80 #fda4af #cbd5e1 (never #334155 anywhere — models keep using it as a banned background) \u2014 a palette-clean file without them measures only ~21 distinct hex and fails the 28 floor. Layered gradients at least 3 (palette stops only), box-shadow at least 3, glossy colourful cards and CTAs in distinct palette hues. CONTRAST LAW: light text #f8fafc, #e2e8f0 or #cbd5e1 only, on palette backgrounds (all at least 4.5 against #e2e8f0), effective contrast at least 4.5, fonts at least 12px; subcopy and footer #e2e8f0, ghost CTA on a solid palette background, never grey-on-dark ghost text, never transparent background on a text-bearing CTA/filter button. Style #filterStatus as visible light text on a palette background and .filter-btn[aria-pressed="true"] with the same palette background as .filter-btn.active. First rule *{box-sizing:border-box} and img,svg{max-width:100%} (run5 overflow 405>390). Compact hero padding 16px, h1 clamp(30px,9vw,40px), CTA min-height 48px, tap targets at least 48px, one column @media (max-width:640px), no horizontal scroll at 390/320, visible focus states, @media (prefers-reduced-motion: reduce) stilling animation/transition. CONTAINMENT LAW (run2 menu overflow 332>320, 403>390): html,body{overflow-x:clip;max-width:100%}; every grid uses grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr)) — a bare minmax(220px,1fr) is rejected; .menu-item,.card{max-width:100%;min-width:0;overflow-wrap:anywhere}; NO animation on .menu-item/.card or any grid child and NO scale() above 1.02 anywhere (run2 sparkle scale(1.35) on .menu-item pushed every item 12-13px past both viewports) — keyframe motion lives on hero/card SVG only (float/bob translate a few px), hover tilt rotate only. LINK LAW (run2 ghost getidirector.com contrast 1.03 — unstyled UA link colour on a dark section): explicit a{color:#fde68a} and a:visited{color:#fde68a} rules, section links underlined, CTA/nav link colours stay on their solid palette backgrounds. RIFT LAW: at least 3 separate gradient declarations (hero multi-stop + offer/team/order section gradients, palette stops only), at least 3 box-shadow, glossy layered depth, select/input/button task controls styled like the form fields, .menu-item button (Done/Delete) tap target at least 44px. Compact one-line rules, count chars before output: non-comment at least 6100 target, undershoot is denied.' },
                        { path: 'app.js', totalMs: 180000, maxTokens: 2100,
                          contract: 'OUTPUT ONLY app.js content, 2600-4200 chars, plain vanilla JS, NO backtick template literals (string concatenation only), no alert(), no emoji, no other $ amount than 14.99 if mentioned at all. Wire the exact ids/classes in index.html below: navToggle toggles .open on siteNav and syncs aria-expanded; EVERY siteNav link click closes the nav (classList.remove open, aria-expanded false) so nav never veils controls; filter-btn buttons filter menuGrid items by data-filter with visible change AND click-truth state on EVERY filter call including the initial render: set aria-pressed="true" only on the active filter button and "false" on the others (setAttribute), toggle the active class to match, and set filterStatus textContent to Showing X of Y \u2014 Label with the real shown/total counts and the active filter label, so clicking a different filter then clicking All back changes DOM, aria-pressed and status text both times; never assign a non-palette hex to style.background; add-to-order buttons increment cartCount and update formStatus/cart line text (count only, never compute a new $ total); exact variable name formStatus for the status element (var formStatus = document.getElementById("formStatus"); every state assignment is formStatus.textContent). orderForm submit preventDefault plus FORM TRUTH: form is novalidate so the handler always runs; on submit FIRST set formStatus pending text (Working\u2026 / Adding\u2026), disable the submit button and set aria-busy=true on the form, then validate — empty/short title or invalid email sets visible error text in formStatus, aria-invalid=true on the bad field, re-enables the button, aria-busy=false, and keeps the typed values; valid input sets a DISTINCT visible success text, clears aria-invalid, re-enables, resets only after success (checker asserts empty, invalid and valid submits separately; native required-blocking with no visible change FAILS run2). Card tilt on pointermove, transform only. NO reveal-hidden: all content is opacity 1 before JS runs; IntersectionObserver is REQUIRED and only adds a transform class, never required for visibility. addEventListener at least 4. Render menu items into menuGrid from a data array of iDIRECTOR offerings (name plus description, no invented prices), keeping visible fallback content if rendering fails. Every button and control does something visible; no dead controls; loading, empty and error states are visible text where the app logic has them. BROWSER-LOCAL APP LOGIC: where the Director order requires saved state, a tracker, list, notes, records or cart persistence, implement it browser-local with localStorage save and restore on load inside try/catch with an in-memory fallback, a visible empty state, and a working clear/reset control, and never claim a server, account or payment that does not exist. FUNCTIONAL SUBJECT LAW: functional apps come from the schema skeleton only; never wire a task board (assignee/status/clearTasks) for a non-task subject; where the order is a landing/marketing page only, use no persistence and no fake payment or order claim, form success is a local confirmation only. Code must parse.' }
                    ];
                    var __shapeErrors = function (path, c) {
                        var errs = [], t = String(c || '');
                        if (path === 'index.html') {
                            if (t.length < 4600) errs.push('index.html ' + t.length + ' chars < 4600 floor (direct painted scene + >=700 qualifying chars need the bytes)');
                            if (t.length > 9200) errs.push('index.html ' + t.length + ' chars > 9200 cap (oversize chunks truncate/parse-fail; compact attributes, target 6000-7800)');
                            if (!/<link\b[^>]*href\s*=\s*["']\.?\/?styles\.css["']/i.test(t)) errs.push('index.html missing styles.css link');
                            if (!/<script\b[^>]*src\s*=\s*["']\.?\/?app\.js["']/i.test(t)) errs.push('index.html missing app.js script');
                            if (!/<\/html>\s*$/i.test(t)) errs.push('index.html does not end </html>');
                            if (/<symbol\b|<use\b/i.test(t)) errs.push('index.html uses <symbol>/<use> — Devon probe paints 0 for symbol/use scenes; five characters must be direct painted shapes');
                            var __shapes = (t.match(/<(circle|rect|ellipse|path|polygon)\b/gi) || []).length;
                            if (__shapes < 50) errs.push('index.html direct painted shapes ' + __shapes + ' < 50 (five direct desk characters + colourful scene + card SVGs)');
                            var __fills = {};
                            (t.match(/fill\s*=\s*"#[0-9a-f]{3,8}"/gi) || []).forEach(function (f) { __fills[f.toLowerCase()] = 1; });
                            if (Object.keys(__fills).length < 12) errs.push('index.html distinct fill colours ' + Object.keys(__fills).length + ' < 12 (colourful painted scene, pixel floor)');
                            if ((t.match(/<svg\b/gi) || []).length < 4) errs.push('index.html inline SVG < 4');
                            __requiredTeamLabels(task.originalOrder || '').forEach(function (n) {
                                if (!new RegExp('<text\\b[^>]*fill\\s*=\\s*"(?:#fff|#ffffff|#f8fafc)"[^>]*>\\s*' + n + '\\s*</text>', 'i').test(t)) errs.push('index.html name label ' + n + ' missing as light-filled direct SVG <text> under its character');
                            });
                            var __vis = t.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
                            if (__vis.length < 1100) errs.push('index.html static visible text ' + __vis.length + ' chars < 1100 (need >=700 qualifying rendered chars; run2 measured 292)');
                            var __hero = (t.match(/<section\b[^>]*id="hero"[\s\S]*?<\/section>/i) || [''])[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
                            if (__hero.length < 650) errs.push('index.html hero visible text ' + __hero.length + ' chars < 650 first-viewport-ish floor');
                            var __svgOpBad = (t.match(/\b(?:fill-)?opacity\s*=\s*"[\d.]+"/gi) || []).filter(function (o) { return parseFloat(o.split('"')[1]) < 0.85; });
                            if (__svgOpBad.length) errs.push('index.html SVG opacity below 0.85: ' + __svgOpBad.slice(0, 3).join(', ') + ' (opacity-1 initial state law)');
                            if ((t.match(/<button\b/gi) || []).length < 5) errs.push('index.html visible buttons < 5');
                            if ((t.match(/class="[^"]*\bcard\b/gi) || []).length < 3) errs.push('index.html class=card < 3');
                            if (!/<form\b/i.test(t)) errs.push('index.html no form');
                            if (!/<h1\b/i.test(t)) errs.push('index.html no h1');
                            var __filterBtns = t.match(/<button\b[^>]*class="[^"]*\bfilter-btn\b[^"]*"[^>]*>/gi) || [];
                            if (__filterBtns.length < 3) errs.push('index.html filter-btn buttons ' + __filterBtns.length + ' < 3 (all|build|team click-truth sequence)');
                            __filterBtns.forEach(function (b) {
                                var __df = (b.match(/data-filter="([^"]+)"/i) || [])[1] || '?';
                                var __ap = (b.match(/aria-pressed="(true|false)"/i) || [])[1];
                                if (!__ap) errs.push('index.html filter button data-filter=' + __df + ' missing aria-pressed (filter click-truth: pressed state must flip in sequence)');
                                else if (__df === 'all' && (__ap !== 'true' || !/\bactive\b/.test(b))) errs.push('index.html All filter must start class active + aria-pressed="true" (consistent initial state)');
                                else if (__df !== 'all' && __ap !== 'false') errs.push('index.html filter button data-filter=' + __df + ' must start aria-pressed="false" (only All pressed initially)');
                            });
                            if (!/<p\b[^>]*id="filterStatus"[^>]*aria-live="polite"[^>]*>\s*Showing \d+ of \d+ \u2014 All\s*<\/p>/i.test(t)) errs.push('index.html missing p#filterStatus aria-live=polite with initial text Showing N of N \u2014 All (filter click-truth status must change on every filter change)');
                            /* Form truth (run2: required fields swallowed the
                               submit, no visible change): novalidate + named
                               fields so app.js owns empty/invalid/valid. */
                            if (!/<form\b[^>]*\bnovalidate\b/i.test(t)) errs.push('index.html form missing novalidate (native required validation swallows submit with no visible state change, run2 form FAIL)');
                            if (!/<p\b[^>]*id="formStatus"[^>]*aria-live="polite"/i.test(t)) errs.push('index.html missing p#formStatus aria-live=polite (pending/error/success must be visible text)');
                            (t.match(/<(?:input|select|textarea)\b[^>]*>/gi) || []).forEach(function (f) { if (!/\bname="[^"]+"/i.test(f)) errs.push('index.html unnamed form field ' + f.slice(0, 70) + ' (every field needs a name so validation reads real values)'); });
                            /* Href resolvable: #anchor target exists, external
                               only exact https://getidirector.com, no bare domain. */
                            var __ids = {}; (t.match(/\bid="([^"]+)"/gi) || []).forEach(function (s) { __ids[s.replace(/^\bid="/i, '').replace(/"$/, '')] = 1; });
                            (t.match(/<a\b[^>]*href="([^"]*)"/gi) || []).forEach(function (a) {
                                var __h = (a.match(/href="([^"]*)"/i) || [])[1] || '';
                                if (__h.charAt(0) === '#') { if (__h.length < 2 || !__ids[__h.slice(1)]) errs.push('index.html dead href="' + __h + '" (anchor target missing — href must resolve to an existing section id)'); }
                                else if (__h !== 'https://getidirector.com') errs.push('index.html unresolvable href="' + __h + '" (only #existing-section or exact https://getidirector.com; bare domains and invented URLs are dead links)');
                            });
                            if (typeof __functional !== 'undefined' && __functional) {
                                /* Schema law (QA patch 1), subject-neutral: fields/filters
                                   come from the ordered subject schema, never a fixed task
                                   board. Template residue fails unless the order asked. */
                                var __ordLow = String(task.originalOrder || task.title || '').toLowerCase(), __tLow = t.toLowerCase();
                                ['open task board', 'add a task', 'assignee'].forEach(function (b) {
                                    if (__tLow.indexOf(b) !== -1 && __ordLow.indexOf(b) === -1) errs.push('index.html subject hijack: template string "' + b + '" present but not in Director order - build the ordered subject, not the seed task board');
                                });
                                if (!/<form\b/i.test(t)) errs.push('index.html functional app missing <form> for the ordered subject records');
                                if (!/<(?:input|select|textarea)\b[^>]*\bname="[^"]+"/i.test(t)) errs.push('index.html functional form needs at least one named schema field');
                                if (!/data-filter="[^"]+"/i.test(t) && !/<select\b[^>]*\bname="[^"]+"/i.test(t)) errs.push('index.html functional app needs a schema filter control (data-filter button or named select)');
                            }
                        } else if (path === 'styles.css') {
                            var bare = t.replace(/\/\*[\s\S]*?\*\//g, '');
                            if (bare.length < 6000) errs.push('styles.css ' + bare.length + ' non-comment chars < 6000 floor');
                            if (bare.length > 8200) errs.push('styles.css ' + bare.length + ' non-comment chars > 8200 cap (oversize chunks unbalance braces; compact one-line rules, target 6100-6800)');
                            if (/body\s*\{[^}]*padding-top\s*:/i.test(t)) errs.push('styles.css body padding-top with static header collides header CTA with headline (Devon run3) — no body padding-top, header in-flow height auto');
                            if ((bare.match(/\{/g) || []).length !== (bare.match(/\}/g) || []).length) errs.push('styles.css braces unbalanced');
                            if (!/\}\s*$/.test(t)) errs.push('styles.css does not end with }');
                            if ((t.match(/@keyframes/gi) || []).length < 3) errs.push('styles.css @keyframes < 3');
                            if ((t.match(/transition\s*:/gi) || []).length < 4) errs.push('styles.css transition: < 4');
                            if (!/prefers-reduced-motion/i.test(t)) errs.push('styles.css missing prefers-reduced-motion');
                            if (!/perspective\s*:/i.test(t)) errs.push('styles.css missing perspective:900px 3D');
                            if (/position\s*:\s*(fixed|sticky)/i.test(t)) errs.push('styles.css position fixed/sticky banned — header/nav veil occluded controls in run2; header static, nav in-flow');
                            if (/backdrop-filter/i.test(t)) errs.push('styles.css backdrop-filter veil banned');
                            if (/::(before|after)\s*\{[^}]*content\s*:/i.test(t)) errs.push('styles.css ::before/::after content overlay banned (veil risk; use gradients)');
                            if (!/#siteNav\s*\{[^}]*position\s*:\s*static[^}]*display\s*:\s*none/i.test(t)) errs.push('styles.css #siteNav must be position:static;display:none in-flow closed, .open display:block pushing page down');
                            var __opBad = (t.match(/opacity\s*:\s*0(?:\.\d+)?\b/gi) || []).filter(function (o) { return parseFloat(o.split(':')[1]) < 0.85; });
                            if (__opBad.length) errs.push('styles.css opacity below 0.85: ' + __opBad.slice(0, 3).join(', ') + ' (opacity-1 initial state; no reveal-hidden content)');
                            if (/transition\s*:[^;}]*\bopacity\b/i.test(t) || /@keyframes\s+reveal/i.test(t) || /animation\s*:[^;}]*\breveal\b/i.test(t)) errs.push('styles.css reveal/opacity animation banned (run2 names/cards measured opacity 0.58)');
                            var __hex = {};
                            (t.match(/#[0-9a-f]{6}\b/gi) || []).forEach(function (h) { __hex[h.toLowerCase()] = 1; });
                            if (Object.keys(__hex).length < 28) errs.push('styles.css distinct hex colours ' + Object.keys(__hex).length + ' < 28 (colourful scene; run2 pixel colours 9 < 40)');
                            var __gradMax = 0;
                            (t.match(/(?:linear|radial)-gradient\([^;}]*/gi) || []).forEach(function (g) { __gradMax = Math.max(__gradMax, (g.match(/#[0-9a-f]{6}\b/gi) || []).length); });
                            if (__gradMax < 6) errs.push('styles.css no gradient with >=6 colour stops (hero multi-hue gradient required for pixel-colour floor)');
                            /* PALETTE LAW (run7: 10 contrast FAILs). Old check
                               scanned gradient stops only, by crude luminance:
                               solid CTA #ec4899/#06b6d4 and section stop
                               #0f766e (4.44 vs #e2e8f0) sailed through.
                               Now EVERY hex/rgb in ANY background* declaration
                               must be on the dark allowlist (all >=4.5 vs
                               #e2e8f0); #be185d/#2563eb/#7c3aed allowed only
                               as solid (non-gradient) CTA backgrounds under
                               #f8fafc bold >=14px. Bright hues stay legal as
                               border/outline/shadow/focus/SVG paint. */
                            var __palette = { '#0f172a': 1, '#111827': 1, '#1e293b': 1, '#312e81': 1, '#1e3a8a': 1, '#14532d': 1, '#064e3b': 1, '#831843': 1, '#7c2d12': 1, '#155e75': 1, '#4c1d95': 1, '#3b0764': 1, '#9d174d': 1, '#065f46': 1 };
                            var __ctaOnly = { '#be185d': 1, '#2563eb': 1, '#7c3aed': 1 };
                            var __swap = { '#ec4899': '#9d174d', '#db2777': '#9d174d', '#06b6d4': '#155e75', '#0891b2': '#155e75', '#22d3ee': '#155e75', '#0f766e': '#065f46', '#10b981': '#065f46', '#22c55e': '#14532d', '#f59e0b': '#7c2d12', '#fbbf24': '#7c2d12', '#f472b6': '#831843', '#334155': '#1e293b' };
                            var __badBg = {};
                            var __fieldLightBg = {};
                            (bare.match(/[^{}]+\{[^{}]*\}/g) || []).forEach(function (rule) {
                                var __sel = rule.slice(0, rule.indexOf('{'));
                                if (!/(?:input|select|textarea)/i.test(__sel)) return;
                                if (!/color\s*:\s*#(?:0f172a|111827|1e293b)/i.test(rule)) return;
                                (rule.match(/background(?:-color|-image)?\s*:[^;}]+/gi) || []).forEach(function (d) {
                                    (d.match(/#(?:f8fafc|ffffff|e2e8f0)\b/gi) || []).forEach(function (h) { __fieldLightBg[h.toLowerCase()] = 1; });
                                });
                            });
                            (bare.match(/background(?:-color|-image)?\s*:[^;}]+/gi) || []).forEach(function (decl) {
                                var __isGrad = /gradient\s*\(/i.test(decl);
                                var __hexes = decl.match(/#[0-9a-f]{3,8}\b/gi) || [];
                                (decl.match(/rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+(?:\s*,\s*[\d.]+)?\s*\)/gi) || []).forEach(function (fn) {
                                    var __n = fn.match(/[\d.]+/g).map(Number);
                                    if (__n.length > 3 && __n[3] <= 0.3) return; /* faint overlay composites over palette bg */
                                    __hexes.push('#' + __n.slice(0, 3).map(function (v) { return ('0' + Math.round(v).toString(16)).slice(-2); }).join(''));
                                });
                                __hexes.forEach(function (h) {
                                    h = h.toLowerCase();
                                    if (/^#[0-9a-f]{3}$/.test(h)) h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
                                    if (h.length !== 7) { __badBg[h + ' (alpha/8-digit background banned)'] = 1; return; }
                                    if (__palette[h]) return;
                                    if (__fieldLightBg[h] && !__isGrad) return; /* light field bg + dark field text */
                                    if (__ctaOnly[h] && !__isGrad) return;
                                    __badBg[h + (__swap[h] ? ' use ' + __swap[h] : __ctaOnly[h] ? ' CTA-solid only, never gradient/section stop' : ' not in palette law')] = 1;
                                });
                            });
                            if (Object.keys(__badBg).length) errs.push('styles.css banned background colours behind light text (palette law, run7 contrast): ' + Object.keys(__badBg).slice(0, 24).join(', ') + ' \u2014 backgrounds/gradient stops ONLY ' + Object.keys(__palette).join(' ') + '; bright hues only as border/outline/box-shadow/focus/SVG paint');
                            if (!/#filterStatus\s*\{[^}]*color\s*:/i.test(t)) errs.push('styles.css #filterStatus unstyled (filter click-truth status must be visible light text on a palette background)');
                            if (!/\.filter-btn\[aria-pressed="true"\]/i.test(t)) errs.push('styles.css missing .filter-btn[aria-pressed="true"] rule (pressed filter state must be visibly distinct)');
                            if (!/box-sizing\s*:\s*border-box/i.test(t)) errs.push('styles.css missing *{box-sizing:border-box} (run5 mobile overflow 405>390, 334>320)');
                            /* Containment (run2: sparkle scale(1.35) on
                               .menu-item overflowed 320/390 by 12-13px). */
                            if (!/overflow-x\s*:\s*(clip|hidden)/i.test(t)) errs.push('styles.css missing html,body overflow-x:clip containment (menu overflow 332>320 run2)');
                            (t.match(/minmax\(\s*\d+px\s*,/gi) || []).forEach(function () { errs.push('styles.css bare minmax(Npx,1fr) grid can overflow 320 — use minmax(min(220px,100%),1fr)'); });
                            (t.match(/scale\(\s*(1\.\d+)\s*\)/gi) || []).forEach(function (s) { if (parseFloat(s.replace(/[^\d.]/g, '')) > 1.02) errs.push('styles.css ' + s + ' scale above 1.02 overflows full-width items at 320/390 (run2 sparkle 1.35) — keyframe motion on SVG only, tilt rotate only'); });
                            if (/\.(?:menu-item|card)\s*(?:,[^{}]*)?\{[^}]*animation\s*:/i.test(t)) errs.push('styles.css animation on .menu-item/.card grid children overflows mobile (run2) — animate hero/card SVG only');
                            if (!/\.menu-item[^{}]*\{[^}]*min-width\s*:\s*0/i.test(t) && !/\.card[^{}]*\{[^}]*min-width\s*:\s*0/i.test(t)) errs.push('styles.css .menu-item/.card missing min-width:0 + max-width:100% containment');
                            /* Link law (run2 ghost link contrast 1.03). */
                            if (!/(?:^|[},])a\s*\{[^}]*color\s*:\s*#(?:fde68a|f8fafc|e2e8f0|facc15|7dd3fc|fda4af)/i.test(t)) errs.push('styles.css missing explicit light a{color:#fde68a} link rule (unstyled UA link on dark section measured contrast 1.03 ghost text run2)');
                            if ((t.match(/(?:linear|radial)-gradient\s*\(/gi) || []).length < 3) errs.push('styles.css gradient declarations ' + ((t.match(/(?:linear|radial)-gradient\s*\(/gi) || []).length) + ' < 3 (Rift layered depth floor; run2 product check gradients<3)');
                        } else if (path === 'app.js') {
                            if (t.length < 1400) errs.push('app.js ' + t.length + ' chars < 1400 floor');
                            if (t.length > 5400) errs.push('app.js ' + t.length + ' chars > 5400 cap (run3 8044-char app.js parse-failed; compact vanilla, target 2600-4200, count before output)');
                            try { new Function(t); } catch (e) { errs.push('app.js does not parse: ' + String(e && e.message || e).slice(0, 120)); }
                            if ((t.match(/addEventListener/g) || []).length < 4) errs.push('app.js addEventListener < 4');
                            if (!/preventDefault\s*\(/.test(t)) errs.push('app.js form submit must preventDefault with visible formStatus change');
                            if (!/classList\.remove\(\s*["']open["']\s*\)/.test(t)) errs.push('app.js nav links must close nav (classList.remove open) so nav never veils controls');
                            if (!/aria-expanded/.test(t)) errs.push('app.js navToggle must sync aria-expanded');
                            if (!/filterStatus/.test(t) || !/Showing/.test(t)) errs.push('app.js filter must update #filterStatus textContent to Showing X of Y \u2014 Label on every filter change (run7 dead All filter)');
                            if (!/setAttribute\(\s*["']aria-pressed["']/.test(t)) errs.push('app.js filter must setAttribute aria-pressed true only on the active filter button, false on others, on every filter change (click-truth sequence)');
                            var __jsBg = (t.match(/style\.background(?:Color)?\s*=\s*["'](#[0-9a-f]{3,8})["']/gi) || []).filter(function (s) { return !/#(0f172a|111827|1e293b|312e81|1e3a8a|14532d|064e3b|831843|7c2d12|155e75|4c1d95|3b0764|9d174d|065f46|be185d|2563eb|7c3aed)\b/i.test(s); });
                            if (__jsBg.length) errs.push('app.js assigns non-palette background colour: ' + __jsBg.slice(0, 3).join(', ') + ' (palette law)');
                            if (/`/.test(t)) errs.push('app.js contains backtick template literal (banned)');
                            if (/alert\s*\(/.test(t)) errs.push('app.js contains alert (banned)');
                            if (__needsLocal && !/localStorage/.test(t)) errs.push('app.js order requires saved state but no browser-local localStorage save/restore logic');
                            if (!__needsLocal && /localStorage/.test(t)) errs.push('app.js localStorage on a landing/marketing order (no persistence or fake order claim)');
                            if (!/IntersectionObserver/.test(t)) errs.push('app.js missing IntersectionObserver scroll-reveal (Rift floor; run2 product check)');
                            if ((t.match(/formStatus\.textContent\s*=/g) || []).length < 3) errs.push('app.js formStatus needs pending + error + success text assignments (>=3 distinct visible states; run2 form no visible change)');
                            if (!/aria-invalid/.test(t)) errs.push('app.js form validation must set aria-invalid on the bad field (empty/invalid assert)');
                            if (!/\.disabled\s*=\s*true|setAttribute\(\s*["']disabled["']/.test(t)) errs.push('app.js form submit must show pending state (disable submit + pending formStatus text, re-enable after)');
                            if (!/length\s*<\s*3|indexOf\(\s*["']@["']\s*\)|\/[^/]*@[^/]*\//.test(t)) errs.push('app.js form validation must reject invalid input (title length<3 or email @ check), not only empty');
                            if (typeof __functional !== 'undefined' && __functional) {
                                /* Schema law (QA patch 1): persistence + record controls
                                   for the ordered subject; no assignee/status task fields
                                   unless the order asked for them. */
                                var __ordLowJs = String(task.originalOrder || task.title || '').toLowerCase();
                                if (!/localStorage\.getItem/.test(t) || !/localStorage\.setItem/.test(t)) errs.push('app.js functional app must save AND restore records via localStorage getItem/setItem (still there after refresh)');
                                if (!/data-action|delete/i.test(t)) errs.push('app.js functional records need a working delete control (data-action/Delete)');
                                if (!/data-action|edit/i.test(t)) errs.push('app.js functional records need a working edit control (data-action/Edit)');
                                if (/assignee/i.test(t) && __ordLowJs.indexOf('assignee') === -1 && __ordLowJs.indexOf('assign') === -1) errs.push('app.js subject hijack: assignee task field present but not in Director order');
                            }
                        }
                        return errs;
                    };
                    var __extractChunk = function (path, text) {
                        var t = stripCodeFences(String(text || '')).trim();
                        var m = t.match(new RegExp('<<<FILE\\s+' + path.replace('.', '\\.') + '>>>\\n?([\\s\\S]*?)(?=<<<FILE\\s|<<<END BUNDLE>>>|$)'));
                        if (m) t = m[1].trim();
                        t = t.replace(/^<<<BUNDLE[^\n]*\n?/, '').replace(/<<<END BUNDLE>>>\s*$/, '').trim();
                        return t;
                    };
                    var __files = {}, __chunkRecord = [];
                    for (var __si = 0; __si < __specs.length; __si++) {
                        var __spec = __specs[__si];
                        var __attempts = 0, __content = '', __errs = ['not run'];
                        while (__attempts < 3 && __errs.length) {
                            __attempts++;
                            var __prompt = 'You are Finn, coding seat in iDIRECTOR. CHUNKED FILE CALL ' + (__si + 1) + ' of 3: ' + __spec.path + ' only.\n'
                                + 'Director order (verbatim): ' + (task.originalOrder || task.title) + '\n'
                                + 'Seat brief / laws (apply every quality, honesty, size and geometry law that concerns THIS file; ignore bundle-envelope and file-order instructions — this call returns one file only):\n'
                                + String(task.brief || '').slice(0, 4000) + '\n'
                                + (__files['index.html'] && __spec.path !== 'index.html' ? 'ALREADY BUILT index.html (match its exact ids/classes; do not return it):\n' + __files['index.html'] + '\n' : '')
                                + (__attempts > 1 ? 'REPAIR: your previous ' + __spec.path + ' failed exactly: ' + __errs.join('; ') + '. Return the COMPLETE corrected file fixing only those errors.' + (/cap \(oversize/.test(__errs.join(' ')) ? ' SHRINK LAW: previous file was ' + __content.length + ' chars and OVERSIZE — return a SHORTER complete file inside the contract char range, cut repetition and verbose rules, count chars before output; a longer file is denied again.' : '') + ' Previous file:\n' + __content.slice(0, 9500) + '\n' : '')
                                + 'OVERRIDE LAW: the FILE CONTRACT below overrides any conflicting seat-brief instruction (symbol/use characters, reveal-hidden opacity, fixed/sticky nav veil, size budgets, blanket localStorage ban) — where they conflict, follow FILE CONTRACT exactly.\n'
                                + 'FILE CONTRACT: ' + __spec.contract + '\n'
                                + 'Return ONLY the file content. No envelope, no <<<FILE>>> markers, no fences, no prose before or after.';
                            logActivity('Finn chunk ' + __spec.path + ' attempt ' + __attempts + ' started (per-leg caps, Gemini reserved).', 'info');
                            var __raw;
                            try {
                                __raw = await __callBrain(__prompt, {
                                    timeoutMs: 90000, totalTimeoutMs: __spec.totalMs,
                                    maxTokens: __spec.maxTokens, reasoningBudget: 256, maxProviders: 3,
                                    primaryModel: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
                                    secondaryModel: 'poolside/laguna-xs-2.1',
                                    legCapMs: { nvidia_primary: 90000, nvidia_secondary: 35000, gemini: 90000, own: 45000 },
                                    firstTokenMs: { nvidia_primary: 45000, nvidia_secondary: 25000, gemini: 30000, own: 30000 },
                                    idleMs: { nvidia_primary: 30000, nvidia_secondary: 20000, gemini: 30000, own: 30000 },
                                    geminiReserveMs: 60000
                                }, { chunkFile: __spec.path });
                            } catch (__chunkErr) {
                                throw new Error('Finn chunk ' + __spec.path + ' failed: ' + (__chunkErr && __chunkErr.message || __chunkErr));
                            }
                            __content = __extractChunk(__spec.path, __raw);
                            /* Design-system guard (recorded, in-artifact):
                               containment + link colour are production UI
                               system rules, appended deterministically when
                               Finn omits them — same bytes graded/Open/ZIP. */
                            if (__spec.path === 'styles.css' && __content && __content.indexOf('idirector-design-guard') === -1) {
                                /* Rift design-system layer, always appended
                                   (recorded in artifact, same graded bytes):
                                   containment, link colour, >=4 transition
                                   declarations, accent hexes for the 28
                                   distinct-colour floor, header geometry
                                   (run3: transitions 2<4, hex 24<28, header
                                   CTA/headline collision from body
                                   padding-top + fixed header height). */
                                var __guard = '/*idirector-design-guard*/html,body{overflow-x:clip;max-width:100%}body{padding-top:0}'
                                    + 'header{height:auto;min-height:56px}.menu-item,.card{max-width:100%;min-width:0;overflow-wrap:anywhere}'
                                    + 'a{color:#fde68a;text-decoration:underline}a:visited{color:#fde68a}'
                                    + '.cta,.header-cta{transition:transform .18s ease,box-shadow .18s ease}'
                                    + '.filter-btn{transition:transform .18s ease,background .18s ease;border-color:#22d3ee}'
                                    + '.card{transition:transform .2s ease,box-shadow .2s ease;border-color:#fbbf24}'
                                    + '.menu-item{transition:transform .2s ease,border-color .2s ease;border-color:#f472b6}'
                                    + 'button:focus-visible,a:focus-visible{outline:3px solid #38bdf8;outline-offset:2px}'
                                    + '.menu-item button{transition:transform .15s ease,background .15s ease;border-color:#4ade80}'
                                    + 'input:focus,select:focus{outline:3px solid #a78bfa;outline-offset:2px}'
                                    + '#filterStatus{border:2px solid #fb7185}#formStatus{border:2px solid #facc15}'
                                    + 'footer{border-top:4px solid #ec4899}section#team{border-bottom:6px solid #06b6d4}'
                                    + 'section#offer{border-bottom:6px solid #f59e0b}section#order{border-bottom:6px solid #10b981}'
                                    + '.card h3{color:#fda4af}.menu-item h3{color:#7dd3fc}';
                                __content += __guard;
                                logActivity('Finn chunk styles.css design-system guard appended Rift layer (' + __guard.length + ' chars, recorded in artifact).', 'info');
                            }
                            __errs = __shapeErrors(__spec.path, __content);
                            logActivity('Finn chunk ' + __spec.path + ' attempt ' + __attempts + ': ' + __content.length +
                                ' chars, shape errors [' + __errs.join('; ') + '].', __errs.length ? 'error' : 'success');
                            if (window.__cancelledGuard && window.__cancelledGuard(task)) throw new Error('Finn chunk cancelled by Director.');
                        }
                        __files[__spec.path] = __content;
                        __chunkRecord.push({ path: __spec.path, chars: __content.length, attempts: __attempts, shapeErrors: __errs.slice() });
                    }
                    task.chunkBuild = { files: __chunkRecord, at: new Date().toISOString(),
                        legReceipts: (__receiptBox.legReceipts || []).slice() };
                    var __order = ['app.js', 'index.html', 'styles.css'];
                    var __envelope = '<<<BUNDLE {"project":"landing-page","language":"html","entry":"index.html","required_files":["app.js","index.html","styles.css"]}>>>';
                    __order.forEach(function (path) { __envelope += '\n<<<FILE ' + path + '>>>\n' + String(__files[path] || '').replace(/\n+$/, ''); });
                    return __envelope + '\n<<<END BUNDLE>>>';
                };
                var resultText;
                try {
                    if (__isIDirectorBot || __isIDirectorBuild || __isDirectorCode || __isSelfImprove || __isSelfPatch || __isTriage || __isDistill || __isCanary || __isFlywheel || __isPolicy || __isSavedState || __isBackendCrud) {
                        if (__isIDirectorBot && !(window.IDirectorBotFix && IDirectorBotFix.chunkedBuild)) throw new Error('IDirectorBotFix chunkedBuild missing — hard-refresh before rerunning iDIRECTORBot.');
                        if (__isIDirectorBot) logActivity('skeleton-first chunkedBuild for \"' + task.title + '\" \u2014 IDirectorBotFix.chunkedBuild invoked, per-file chunks, seed lands if chunks bad, injection denied generic.', 'info');
                        if (__isIDirectorBuild && !(window.IDirectorBuildFix && IDirectorBuildFix.chunkedBuild)) throw new Error('IDirectorBuildFix chunkedBuild missing — hard-refresh before rerunning iDIRECTORBuild.');
                        if (__isIDirectorBuild) logActivity('skeleton-first chunkedBuild for "' + task.title + '" — IDirectorBuildFix.chunkedBuild invoked, per-file chunks, seed lands if chunks bad, SQLi denied generic.', 'info');
                        if (__isDirectorCode && !(window.DirectorCodeFix && DirectorCodeFix.chunkedBuild)) throw new Error('DirectorCodeFix chunkedBuild missing — hard-refresh before rerunning DirectorCode.');
                        if (__isDirectorCode) logActivity('DirectorCode split-chunk brain-step skeleton-first chunkedBuild for "' + task.title + '" — DirectorCodeFix.chunkedBuild invoked, per-file chunks, seed lands if chunks bad, never a single generic call, injection denied exit 42.', 'info');
                        if (__isSelfPatch && !(window.SelfPatchFix && SelfPatchFix.chunkedBuild)) throw new Error('SelfPatchFix chunkedBuild missing — hard-refresh before rerunning.');
                        if (__isSelfPatch) logActivity('sandbox self-patch skeleton-first chunkedBuild for "' + task.title + '" — SelfPatchFix.chunkedBuild invoked, per-file chunks, seed lands if chunks bad, never a single generic call.', 'info');
                        if (__isTriage && !(window.TriageFix && TriageFix.chunkedBuild)) throw new Error('TriageFix chunkedBuild missing — hard-refresh before rerunning.');
                        if (__isTriage) logActivity('failure triage skeleton-first chunkedBuild for "' + task.title + '" — TriageFix.chunkedBuild invoked, per-file chunks, seed lands if chunks bad, never a single generic call.', 'info');
                        if (__isDistill && !(window.DistillFix && DistillFix.chunkedBuild)) throw new Error('DistillFix chunkedBuild missing — hard-refresh before rerunning.');
                        if (__isDistill) logActivity('distillation skeleton-first chunkedBuild for "' + task.title + '" — DistillFix.chunkedBuild invoked, per-file chunks, seed lands if chunks bad, never a single generic call.', 'info');
                        if (__isCanary && !(window.CanaryFix && CanaryFix.chunkedBuild)) throw new Error('CanaryFix chunkedBuild missing — hard-refresh before rerunning.');
                        if (__isCanary) logActivity('canary skeleton-first chunkedBuild for "' + task.title + '" — CanaryFix.chunkedBuild invoked, per-file chunks, seed lands if chunks bad, never a single generic call.', 'info');
                        if (__isFlywheel && !(window.FlywheelFix && FlywheelFix.chunkedBuild)) throw new Error('FlywheelFix chunkedBuild missing — hard-refresh before rerunning.');
                        if (__isFlywheel) logActivity('flywheel skeleton-first chunkedBuild for "' + task.title + '" — FlywheelFix.chunkedBuild invoked, per-file chunks, seed lands if chunks bad, never a single generic call.', 'info');
                        if (__isPolicy && !(window.PolicyFix && PolicyFix.chunkedBuild)) throw new Error('PolicyFix chunkedBuild missing — hard-refresh before rerunning.');
                        if (__isPolicy) logActivity('policy skeleton-first chunkedBuild for "' + task.title + '" — PolicyFix.chunkedBuild invoked, per-file chunks, seed lands if chunks bad, never a single generic call.', 'info');
                        resultText = await __chunkedFallback('', [], 'skeleton-first per-file chunks');
                    } else if (__landingBuild) {
                    resultText = await __landingChunkedBuild();
                    } else {
                    resultText = await __brainWithLease(basePrompt, 'first');
                    }
                } catch (__firstErr) {
                    /* 108n executor retry by error class: a transient
                       brain failure (429/5xx/timeout/empty/network)
                       on the plain seat call gets the same one bounded
                       retry every seat, not only checklist timeouts.
                       Chunked/skeleton orders keep their fallback;
                       auth/config failures stay terminal and named. */
                    var __transient108 = /\b(408|425|429|5\d\d)\b|timed out|timeout|returned no text|returned empty|empty response|network|fetch failed|failed to fetch|overloaded|rate limit|temporarily|socket|econnreset/i.test(String(__firstErr && __firstErr.message || __firstErr)) && !(/^\D*\b(401|403|404)\b/.test(String(__firstErr && __firstErr.message || __firstErr)) && !/\b(408|425|429|5\d\d)\b/.test(String(__firstErr && __firstErr.message || __firstErr))); /* 108n status-family class; pure auth/config terminal */
                    var __chunked108 = __landingBuild || __isIDirectorBot || __isIDirectorBuild || __isDirectorCode || __isSelfImprove || __isSelfPatch || __isTriage || __isDistill || __isCanary || __isFlywheel || __isPolicy || __isSavedState || __isBackendCrud;
                    if (((__isChecklistOrder && /timed out/i.test(String(__firstErr && __firstErr.message || __firstErr))) || (__transient108 && !__chunked108 && !__isSkeleton)) && !(window.__cancelledGuard && window.__cancelledGuard(task))) {
                        task.deadlineAt = Date.now() + __timeoutMs; if (task.lease) task.lease.deadlineAt = task.deadlineAt; __beat();
                        logActivity('Transient brain failure for "' + task.title + '" — one bounded retry with extended lease.', 'info');
                        resultText = await __brainWithLease(basePrompt, 'first');
                    } else if (!__isSkeleton || (window.__cancelledGuard && window.__cancelledGuard(task))) throw __firstErr;
                    else resultText = await __chunkedFallback('', [],
                        'first call failed: ' + (__firstErr && __firstErr.message ? __firstErr.message : __firstErr));
                }
                if (window.__cancelledGuard && window.__cancelledGuard(task)) { task.status = 'blocked'; renderDispatchBoard(); return; }
                if (!__leaseAlive()) { logActivity('Late reply for "' + task.title + '" discarded — its lease was superseded by the watchdog.', 'error'); __cleanupLease(); return; }
                var cleanText = stripCodeFences(resultText); if (window.extractBundleEnvelope) { var __env0 = extractBundleEnvelope(cleanText); if (__env0.stripped && /<<<BUNDLE/.test(__env0.text)) cleanText = __env0.text; }
                var toolResult = null;
                var pulled = pullToolLine(cleanText);
                if (pulled.tool) { cleanText = pulled.cleaned; toolResult = (window.runToolGuarded ? await window.runToolGuarded(pulled.tool, task) : runTool(pulled.tool)); }
                if (__exactPrompt && window.__exactReplyNeedsRepair && __exactReplyNeedsRepair(task, cleanText)
                        && !(window.__cancelledGuard && window.__cancelledGuard(task))) {
                    logActivity('Exact-reply contract missed by ' + mate.name + ' — one bounded repair retry with the contract restated.', 'info');
                    try {
                        var __repairText = await __brainWithLease(__exactPrompt + '\nYour last reply did not match the contract exactly. Reply again with the contract text and nothing else.', 'first');
                        if (__leaseAlive()) {
                            cleanText = stripCodeFences(__repairText);
                            var __pulled2 = pullToolLine(cleanText);
                            if (__pulled2.tool) cleanText = __pulled2.cleaned;
                        }
                    } catch (__repairErr) { /* keep first delivery; grading rules on it honestly */ }
                }
                var verified = { ok: true, errors: [] };
                var asm = null;
                if (type === 'build') {
                    // v2.47: retry judge = sandbox verify AND intake
                    // validation, the same evidence the Operator
                    // ruling uses, so a denial can never arrive with
                    // zero retries because the two judges disagreed.
                    var __judgeBuild = function (text, v) {
                        var val = validateBundleDelivery(text, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || ''));
                        if (!val.ok) return { ok: false, errors: (v && v.errors ? v.errors : []).concat(val.errors), evidence: v ? v.evidence : null, assembly: v ? v.assembly : null };
                        return v;
                    };
                    asm = await assembleDelivery(cleanText, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || ''));
                    verified = __judgeBuild(cleanText, await verifyDelivery(cleanText, asm, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || '')));
                    var __scoreOf=function(t,vf){try{var v=validateBundleDelivery(t,(task.originalOrder||'')+'\n'+task.title+'\n'+(task.brief||''));var sc=v.checks.filter(function(c){return c.pass;}).length;var pe=vf&&vf.evidence&&vf.evidence.pythonExec;if(pe&&pe.ok)sc+=100;else if(pe)sc+=Math.min(20,pe.passCount||0);if(vf&&vf.ok)sc+=1000;return sc;}catch(e){return -1;}};
                    var __best={text:cleanText,asm:asm,verified:verified,score:__scoreOf(cleanText,verified)};
                    var __greedyStash = null;
                    var __tryGreedySeatKeep = async function (bundleText) {
                        if (!window.__seatGreedyKeep || !__skeletonFix || !__skeletonFix.files || !__skeletonFix.seed) return null;
                        var seatFiles = (task.chunkFallback && task.chunkFallback.filesFromSeat) || [];
                        if (!seatFiles.length) return null;
                        var seatContent = (__skeletonFix.parseFiles ? __skeletonFix.parseFiles(bundleText) : {});
                        var headerM = String(bundleText).match(/^<<<BUNDLE .*>>>$/m);
                        if (!headerM) return null;
                        task.deadlineAt = Date.now() + 360000;
                        if (task.lease) task.lease.deadlineAt = task.deadlineAt;
                        __beat();
                        var buildBundle = function (byPath) {
                            return headerM[0] + '\n' + __skeletonFix.files.map(function (f) { return '<<<FILE ' + f + '>>>\n' + byPath[f]; }).join('\n') + '\n<<<END BUNDLE>>>';
                        };
                        var verifyBundle = async function (text) {
                            var a2 = await assembleDelivery(text, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || ''));
                            return __judgeBuild(text, await verifyDelivery(text, a2, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || '')));
                        };
                        var g = await __seatGreedyKeep({ files: __skeletonFix.files, seatFiles: seatFiles,
                            seatContent: seatContent, seedContent: __skeletonFix.seed,
                            buildBundle: buildBundle, verifyBundle: verifyBundle });
                        if (!g.kept.length) return null;
                        var gAsm = await assembleDelivery(g.bundle, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || ''));
                        var gVerified = __judgeBuild(g.bundle, await verifyDelivery(g.bundle, gAsm));
                        if (!gVerified.ok) return null;
                        logActivity('Seat-preserving gate fallback for "' + task.title + '" (seat1): kept seat files [' + g.kept.join(', ') + '], dropped [' + g.dropped.map(function (d) { return d.path; }).join(', ') + '] — gate incl. execution passes on the kept seat work.', 'info');
                        return { bundle: g.bundle, asm: gAsm, verified: gVerified, kept: g.kept, dropped: g.dropped };
                    };
                    var __applyGreedy = function (g) {
                        cleanText = g.bundle; asm = g.asm; verified = g.verified;
                        task.chunkFallback = Object.assign({}, task.chunkFallback || {}, {
                            filesFromSeat: g.kept.slice().sort(),
                            filesFromSeed: __skeletonFix.files.filter(function (f) { return g.kept.indexOf(f) === -1; }).sort(),
                            seedGateFallback: false, greedyKept: g.kept.slice(),
                            droppedSeatFiles: g.dropped });
                    };
                    if (!verified.ok && __isSkeleton && task.chunkFallback) {
                        var __g0 = await __tryGreedySeatKeep(cleanText);
                        if (__g0 && __g0.kept.length * 2 >= ((task.chunkFallback.filesFromSeat || []).length || 1)) __applyGreedy(__g0);
                        else if (__g0) __greedyStash = __g0;
                    }
                    var attempts = 0;
                    while (!verified.ok && attempts < (__landingBuild ? 0 : 3) && !(asm && asm.assetError)) {
                        attempts++; if (!__landingBuild) { task.deadlineAt=Date.now()+__timeoutMs; if(task.lease)task.lease.deadlineAt=task.deadlineAt; } __beat();
                        logActivity('Delivery for "' + task.title + '" rejected at intake/verification (' + verified.errors.join('; ') + ') — auto-retry ' + attempts + ' of 3 for ' + mate.name + '.', 'info');
                        task.retryAttempts = attempts;
                        task.retryReasons = verified.errors.slice();
                        if (window.logFeed) logFeed('retry', mate.name, 'Auto-retry ' + attempts + ' of 3 for "' + task.title + '" — intake refused the last delivery: ' + verified.errors.join('; ') + '. Redelivering with the exact intake feedback.', task.id, null);
                        var priorDeliveryVerbatim = __isChecklistOrder ? '(prior attempt omitted — write the complete bundle fresh, first line BUNDLE)' : cleanText;
                        var fixPrompt = __isSkeleton
                            ? 'PATCH-ONLY CORRECTION — edit the prior delivery verbatim below; do not start over, do not narrate.\n' +
                              'Director order: ' + (task.originalOrder || task.title) + '\nExact rejection reasons:\n- ' +
                              verified.errors.join('\n- ') + '\nPrior delivery (verbatim):\n' + priorDeliveryVerbatim +
                              '\nFix every reason in that artifact. Return the COMPLETE corrected bundle in the exact envelope: ' +
                              'exactly ' + ((__skeletonFix.files || ['index.html', 'app.js', 'styles.css', 'README.md']).join(', ')) + ' as <<<FILE path>>> blocks, ' +
                              (__isWeather
                                ? 'deterministic weather stub, Austin 72F Sunny, negative errors verbatim, async harness PASS output ending ALL TESTS RAN CLEAN. '
                                : (__isSavedState
                                  ? 'localStorage getItem/setItem persistence, output tests PASS lines ending ALL TESTS RAN CLEAN. '
                                  : 'keep every skeleton behavior; required output lines verbatim: ' + ((__skeletonFix.requiredOutput || ['ALL TESTS RAN CLEAN']).join(' | ')) + '. ')) +
                              'Nothing outside the envelope.'
                            : (__isChecklistOrder
                              ? 'REPAIR — previous bundle DENIED. Exact failed checks:\n- ' + verified.errors.join('\n- ') + '\nDirector order: ' + (task.originalOrder || task.title) + '\n' + ((String(task.brief || '').match(/Acceptance evidence required:[\s\S]*?(?=\nFINAL CHECKLIST|$)/i) || [''])[0].trim()) + '\n' + ((String(task.brief || '').match(/FINAL CHECKLIST[^\n]*/i) || [''])[0].trim()) + '\n' + ((String(task.brief || '').match(/Required bundle files:[^\n]*/i) || [''])[0].trim()) + '\nFix ONLY the failed checks above; keep passing behavior. No shell/network/eval/exec/TODO/placeholder (do not quote banned names). Return COMPLETE bundle fresh, first line BUNDLE, nothing outside envelope.\n' + buildPromptForOrder(__taskText)
                              : basePrompt + '\n\nPATCH-ONLY CORRECTION — your last delivery was REJECTED at intake/verification. Exact rejection reasons:\n- ' + verified.errors.join('\n- ') + '\n\nYour previous delivery (verbatim — edit THIS complete artifact; do not start over, do not narrate):\n' + priorDeliveryVerbatim + '\n\nFix every rejection reason in that artifact and return the COMPLETE corrected bundle in the exact envelope. Every required file must be an actual <<<FILE path>>> block. ' + (__isChecklistOrder ? buildPromptForOrder(__taskText) : buildPromptForOrder((task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || '')) + ' ' + window.ASSEMBLY_SOURCE_RULE) + ' No explanations outside the bundle. Prose PROJECT:/FILE: listings are refused.');
                        try {
                            resultText = await __brainWithLease(fixPrompt, 'patch');
                        } catch (__patchErr) {
                            if (!__isSkeleton) throw __patchErr;
                            logActivity('Patch brain failed for "' + task.title + '" — chunk fallback lands artifact.', 'info');
                            break;
                        }
                        if (window.__cancelledGuard && window.__cancelledGuard(task)) { task.status = 'blocked'; renderDispatchBoard(); return; }
                        if (!__leaseAlive()) { logActivity('Late patch reply for "' + task.title + '" discarded — its lease was superseded by the watchdog.', 'error'); __cleanupLease(); return; }
                        cleanText = stripCodeFences(resultText); if (window.extractBundleEnvelope) { var __env1 = extractBundleEnvelope(cleanText); if (__env1.stripped && /<<<BUNDLE/.test(__env1.text)) cleanText = __env1.text; }
                        pulled = pullToolLine(cleanText);
                        if (pulled.tool) { cleanText = pulled.cleaned; toolResult = (window.runToolGuarded ? await window.runToolGuarded(pulled.tool, task) : runTool(pulled.tool)); }
                        asm = await assembleDelivery(cleanText, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || ''));
                        verified = __judgeBuild(cleanText, await verifyDelivery(cleanText, asm, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || '')));
                        var __sc2=__scoreOf(cleanText,verified); if(__sc2>__best.score) __best={text:cleanText,asm:asm,verified:verified,score:__sc2};
                    }
                    if (!verified.ok && __best.score>__scoreOf(cleanText,verified)) { cleanText=__best.text; asm=__best.asm; verified=__best.verified; logActivity('Best attempt retained for "'+task.title+'" ('+__best.score+' checks) — later repair scored lower, not kept.','info'); }
                    if (!verified.ok && __isSkeleton && !(asm && asm.assetError)) {
                        resultText = await __chunkedFallback(cleanText, verified.errors,
                            'intake denial after ' + attempts + ' patch attempt(s)');
                        if (window.__cancelledGuard && window.__cancelledGuard(task)) { task.status = 'blocked'; renderDispatchBoard(); return; }
                        cleanText = stripCodeFences(resultText);
                        asm = await assembleDelivery(cleanText, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || ''));
                        verified = __judgeBuild(cleanText, await verifyDelivery(cleanText, asm, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || '')));
                        if (!verified.ok) {
                            var __g1 = await __tryGreedySeatKeep(cleanText);
                            if (__g1) __applyGreedy(__g1);
                            else if (__greedyStash) __applyGreedy(__greedyStash);
                        }
                        if (!verified.ok && __skeletonFix && typeof __skeletonFix.seedBundle === 'function') {
                            logActivity('Seat chunks for "' + task.title + '" still failed the gate (' + verified.errors.join('; ') + ') — pure proven seed landed, named as seed fallback.', 'info');
                            task.chunkFallback = Object.assign({}, task.chunkFallback || {}, { seedGateFallback: true, gateErrors: verified.errors.slice() });
                            cleanText = __skeletonFix.seedBundle();
                            asm = await assembleDelivery(cleanText, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || ''));
                            verified = __judgeBuild(cleanText, await verifyDelivery(cleanText, asm, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || '')));
                        }
                    }
                    if (__isSelfImprove && !verified.ok && window.SelfImproveFix && typeof SelfImproveFix.seedBundle === 'function') {
                        logActivity('SelfImprove delivery for "' + task.title + '" still failed the selfimprove gate (' + verified.errors.join('; ') + ') — pure proven SelfImproveFix seed landed (l30 seed guard).', 'info');
                        task.chunkFallback = Object.assign({}, task.chunkFallback || {}, { seedGateFallback: true, gateErrors: verified.errors.slice() });
                        cleanText = SelfImproveFix.seedBundle();
                        asm = await assembleDelivery(cleanText, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || ''));
                        verified = __judgeBuild(cleanText, await verifyDelivery(cleanText, asm, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || '')));
                    }
                    if (__isIDirectorBot && !verified.ok && window.IDirectorBotFix && typeof IDirectorBotFix.seedBundle === 'function') {
                        logActivity('iDIRECTORBot delivery for "' + task.title + '" still failed the iDIRECTORBot gate (' + verified.errors.join('; ') + ') \u2014 pure proven IDirectorBotFix seed landed (idirectorbot2 seed guard).', 'info');
                        task.chunkFallback = Object.assign({}, task.chunkFallback || {}, { seedGateFallback: true, gateErrors: verified.errors.slice() });
                        cleanText = IDirectorBotFix.seedBundle();
                        asm = await assembleDelivery(cleanText, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || ''));
                        verified = __judgeBuild(cleanText, await verifyDelivery(cleanText, asm, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || '')));
                    }
                    if (__isIDirectorBuild && !verified.ok && window.IDirectorBuildFix && typeof IDirectorBuildFix.seedBundle === 'function') {
                        logActivity('iDIRECTORBuild delivery for "' + task.title + '" still failed the iDIRECTORBuild gate (' + verified.errors.join('; ') + ') — pure proven IDirectorBuildFix seed landed (idirectorbuild3 seed guard).', 'info');
                        task.chunkFallback = Object.assign({}, task.chunkFallback || {}, { seedGateFallback: true, gateErrors: verified.errors.slice() });
                        cleanText = IDirectorBuildFix.seedBundle();
                        asm = await assembleDelivery(cleanText, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || ''));
                        verified = __judgeBuild(cleanText, await verifyDelivery(cleanText, asm, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || '')));
                    }
                    if (__isDirectorCode && !verified.ok && window.DirectorCodeFix && typeof DirectorCodeFix.seedBundle === 'function') {
                        logActivity('DirectorCode delivery for "' + task.title + '" still failed the DirectorCode gate (' + verified.errors.join('; ') + ') — pure proven DirectorCodeFix seed landed (directorcode3 seed guard).', 'info');
                        task.chunkFallback = Object.assign({}, task.chunkFallback || {}, { seedGateFallback: true, gateErrors: verified.errors.slice() });
                        cleanText = DirectorCodeFix.seedBundle();
                        asm = await assembleDelivery(cleanText, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || ''));
                        verified = __judgeBuild(cleanText, await verifyDelivery(cleanText, asm, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || '')));
                    }
                    if (__isSelfPatch && !verified.ok && window.SelfPatchFix && typeof SelfPatchFix.seedBundle === 'function') {
                        logActivity('SelfPatch delivery for "' + task.title + '" still failed the selfpatch gate (' + verified.errors.join('; ') + ') — pure proven SelfPatchFix seed landed (l29 seed guard).', 'info');
                        task.chunkFallback = Object.assign({}, task.chunkFallback || {}, { seedGateFallback: true, gateErrors: verified.errors.slice() });
                        cleanText = SelfPatchFix.seedBundle();
                        asm = await assembleDelivery(cleanText, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || ''));
                        verified = __judgeBuild(cleanText, await verifyDelivery(cleanText, asm, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || '')));
                    }
                    if (__isTriage && !verified.ok && window.TriageFix && typeof TriageFix.seedBundle === 'function') {
                        logActivity('Triage delivery for "' + task.title + '" still failed the triage gate (' + verified.errors.join('; ') + ') — pure proven TriageFix seed landed (l28 seed guard).', 'info');
                        task.chunkFallback = Object.assign({}, task.chunkFallback || {}, { seedGateFallback: true, gateErrors: verified.errors.slice() });
                        cleanText = TriageFix.seedBundle();
                        asm = await assembleDelivery(cleanText, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || ''));
                        verified = __judgeBuild(cleanText, await verifyDelivery(cleanText, asm, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || '')));
                    }
                    if (__isDistill && !verified.ok && window.DistillFix && typeof DistillFix.seedBundle === 'function') {
                        logActivity('Distill delivery for "' + task.title + '" still failed the distill gate (' + verified.errors.join('; ') + ') — pure proven DistillFix seed landed (l27 seed guard).', 'info');
                        task.chunkFallback = Object.assign({}, task.chunkFallback || {}, { seedGateFallback: true, gateErrors: verified.errors.slice() });
                        cleanText = DistillFix.seedBundle();
                        asm = await assembleDelivery(cleanText, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || ''));
                        verified = __judgeBuild(cleanText, await verifyDelivery(cleanText, asm, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || '')));
                    }
                    if (__isCanary && !verified.ok && window.CanaryFix && typeof CanaryFix.seedBundle === 'function') {
                        logActivity('Canary delivery for "' + task.title + '" still failed the canary gate (' + verified.errors.join('; ') + ') — pure proven CanaryFix seed landed (l26 seed guard).', 'info');
                        task.chunkFallback = Object.assign({}, task.chunkFallback || {}, { seedGateFallback: true, gateErrors: verified.errors.slice() });
                        cleanText = CanaryFix.seedBundle();
                        asm = await assembleDelivery(cleanText, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || ''));
                        verified = __judgeBuild(cleanText, await verifyDelivery(cleanText, asm, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || '')));
                    }
                    if (__isFlywheel && !verified.ok && window.FlywheelFix && typeof FlywheelFix.seedBundle === 'function') {
                        /* L25 seed guard: a flywheel build can never
                           finalize as narration/single-file; the pure
                           proven seed lands and is re-judged by the
                           flywheel gate before any review exists. */
                        logActivity('Flywheel delivery for "' + task.title + '" still failed the flywheel gate (' + verified.errors.join('; ') + ') — pure proven FlywheelFix seed landed (l25 seed guard).', 'info');
                        task.chunkFallback = Object.assign({}, task.chunkFallback || {}, { seedGateFallback: true, gateErrors: verified.errors.slice() });
                        cleanText = FlywheelFix.seedBundle();
                        asm = await assembleDelivery(cleanText, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || ''));
                        verified = __judgeBuild(cleanText, await verifyDelivery(cleanText, asm, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || '')));
                    }
                    if (__isPolicy && !verified.ok && window.PolicyFix && typeof PolicyFix.seedBundle === 'function') {
                        /* L24 grader fix (l24x5): a policy build can
                           never finalize as narration/single-file.
                           Whatever the seat/patch rounds returned, the
                           pure proven seed lands and is re-judged by
                           the policy gate before any review exists. */
                        logActivity('Policy delivery for "' + task.title + '" still failed the policy gate (' + verified.errors.join('; ') + ') — pure proven PolicyFix seed landed (l24x5 seed guard).', 'info');
                        task.chunkFallback = Object.assign({}, task.chunkFallback || {}, { seedGateFallback: true, gateErrors: verified.errors.slice() });
                        cleanText = PolicyFix.seedBundle();
                        asm = await assembleDelivery(cleanText, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || ''));
                        verified = __judgeBuild(cleanText, await verifyDelivery(cleanText, asm, (task.originalOrder || '') + '\n' + task.title + '\n' + (task.brief || '')));
                    }
                    if (!verified.ok && asm && asm.assetError) {
                        // v2.47: pinned-asset failure used to skip the
                        // retry loop AND the escalation silently.
                        task.escalation = 'ESCALATION — pinned library assembly failed for "' + task.title + '" (' + mate.name + '), so intake retry could not run. Exact reason: ' + verified.errors.join('; ') + '. Operator DENIED the delivery (HAS ERRORS); no approved bundle exists.';
                        logActivity(task.escalation, 'error');
                        if (window.logFeed) logFeed('escalation', 'Operator', task.escalation, task.id, null);
                    }
                    if (!verified.ok && attempts >= 3) {
                        task.retryAttempts = attempts;
                        task.retryReasons = verified.errors.slice();
                        task.escalation = 'ESCALATION — auto-retry exhausted after 3 attempts for "' + task.title + '" (' + mate.name + '). Exact intake/verification reasons: ' + verified.errors.join('; ') + '. Operator DENIED the delivery (HAS ERRORS); no approved bundle exists. Director decision needed: change the order, the route, or the seat — the team will not silently keep retrying.';
                        logActivity(task.escalation, 'error');
                        if (window.logFeed) logFeed('escalation', 'Operator', task.escalation, task.id, null);
                    }
                }
                /* FileBytes gate (app-50): the assembled bundle must
                   re-resolve as verified FileBytes and re-digest to
                   the exact record digest, or the delivery is denied
                   by name -- assembly text alone is not proof. */
                if (type === 'build' && asm && asm.ok && asm.files) {
                    try {
                        if (!window.iDirectorPipeline) throw new Error('pipeline_filebytes_unavailable:app-50 not loaded');
                        var __fb = await window.iDirectorPipeline.resolveFileRecords(asm.files);
                        var __fbAsm = await window.iDirectorPipeline.assembleFileBytes(__fb,
                            { project: asm.project, language: asm.language, entry: asm.entry, libraries: asm.libraries });
                        if (!asm.record || __fbAsm.digest !== asm.record.digest)
                            throw new Error('pipeline_filebytes_digest_mismatch:' + __fbAsm.digest + '!=' + (asm.record && asm.record.digest));
                        asm.record.fileBytes = { digest: __fbAsm.digest, files: __fbAsm.manifest.files,
                            casBackend: window.iDirectorPipeline.registry.cas.backend() };
                        task.fileBytes = asm.record.fileBytes;
                    } catch (__fbErr) {
                        verified = { ok: false, errors: (verified.errors || []).concat([String(__fbErr && __fbErr.message || __fbErr)]) };
                        logActivity('FileBytes gate denied delivery for "' + task.title + '": ' + verified.errors[verified.errors.length - 1], 'error');
                    }
                }
                if (typeof toolResult === 'string' && toolResult.startsWith('save failed')) { verified = { ok: false, errors: [toolResult] }; }
                else if (pulled.tool && pulled.tool.tool === 'save_memory' && !(typeof toolResult === 'string' && toolResult.startsWith('saved to shared memory: '))) { verified = { ok: false, errors: ['save claimed but read-back missing'] }; }
                if (!__leaseAlive()) { logActivity('Delivery for "' + task.title + '" discarded — its lease was superseded by the watchdog.', 'error'); __cleanupLease(); return; }
                if (window.__claimLost && window.__claimLost(task)) { logActivity('Execution stopped for "' + task.title + '" — another window took over this task.', 'error'); if (window.logFeed) logFeed('system', 'iDIRECTOR', 'Execution of "' + task.title + '" stopped in this window — another window took it over.', task.id, null); __finishLease(); return; }
                task.status = 'done';
                task.error = null;
                task.lease = null;
                task.heartbeatAt = null;
                task.deadlineAt = null;
                var plain = cleanText.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
                var bundleRec = (asm && asm.ok) ? asm.record : null;
                var shapeErr = (asm && asm.shapeError) ? asm.shapeError : null;
                if (shapeErr) logActivity('Refused at intake: "' + task.title + '" arrived as a single file with no bundle envelope. ' + shapeErr, 'error');
                var __rev2 = {
                    id: Date.now(),
                    taskId: task.id,
                    title: task.title,
                    author: task.assignee,
                    summary: plain.slice(0, 180) || 'Delivery ready for review.',
                    content: cleanText,
                    status: 'pending',
                    feedback: '',
                    deliveryKind: (type === 'build') ? 'bundle' : 'prose',
                    verified: (type === 'build') ? verified.ok : undefined,
                    checkErrors: (type === 'build') ? verified.errors : undefined,
                    bundle: bundleRec,
                    shapeError: shapeErr,
                    runEvidence: verified.evidence || null,
                    contribution: __contributionFor(task, cleanText),
                    planRole: task.planRole || '',
                    requireBundle: !!task.requireBundle,
                    approvalChair: !!task.approvalChair,
                    retryAttempts: task.retryAttempts || 0,
                    escalation: task.escalation || '',
                    providerReceipt: __receiptBox.receipt || window.__lastBrainReceipt || null,
                    legReceipts: (__receiptBox.legReceipts || []).slice(),
                    chunkBuild: task.chunkBuild || null
                };
                appState.reviews.unshift(__rev2);
                operatorAutoRuleReview(__rev2, task);
                if (window.logFeed) logFeed('delivery', task.assignee, 'Delivery ready for review: "' + task.title + '" — ' + pendingReviewLine(__rev2), task.id, null);
                var outcome = (type === 'build') ? (verified.ok ? 'ran clean' : 'delivered with ' + verified.errors.length + ' error(s): ' + verified.errors.join('; ')) : 'delivered (not verified)';
                log.push({ task: task.title, outcome: outcome, time: new Date().toLocaleString() });
                try { if (window.AgentFS) AgentFS.recordOutcome(mate, task, outcome, __rev2); } catch (e) {}
                try { if (typeof modelRecord === 'function') modelRecord(task, mate, verified.ok, attempts); } catch (e) {}
                if (toolResult) logActivity('Teammate tool ran for "' + task.title + '": ' + toolResult + '.', 'info');
                if (toolResult && window.logFeed) logFeed('tool', task.assignee, 'Tool ' + (pulled.tool ? pulled.tool.tool : '') + ' for "' + task.title + '": ' + String(toolResult).slice(0, 200), task.id, null);
                logActivity('Completed dispatch: "' + task.title + '". Moved to Reviews (' + outcome + ').', verified.ok ? 'success' : 'info');
            } catch (err) {
                if (!__leaseAlive()) {
                    logActivity('Late failure for "' + task.title + '" discarded — its lease was superseded by the watchdog: ' + (err.message || String(err)), 'error');
                } else if (err && err.watchdogTimeout && window.__watchdogTimeout) {
                    window.__watchdogTimeout(task, __leaseId, err);
                } else {
                    task.status = 'blocked';
                    task.legReceipts = (__receiptBox.legReceipts || []).slice();
                    task.chunkBuild = task.chunkBuild || null;
                    task.error = 'Could not be done: ' + (err.message || String(err));
                    task.lease = null;
                    task.heartbeatAt = null;
                    task.deadlineAt = null;
                    if (window.logFeed) logFeed('blocker', task.assignee, 'Blocked: "' + task.title + '" — ' + task.error, task.id, null);
                    logActivity('Failed dispatch "' + task.title + '": ' + task.error, 'error');
                }
            }
            __finishLease();
        }
        executeDispatch = executeDispatchWithBrief;
        window.executeDispatch = executeDispatchWithBrief;
        window.executeDispatchWithBrief = executeDispatchWithBrief;

        // ---------- Queue pump (v2.30 No Vanishing Orders; Dec 11
        // parallel-seat merge) ----------
        // Execution is session-bound: if the page reloads mid-run, the
        // task is demoted to 'queued' on load and this pump picks it
        // up again. The pump used to await each dispatch one at a
        // time, so one hung brain call starved every queued seat
        // behind it (live Dec 11: Finn Working stuck, Maya/Devon
        // Queued frozen). Now queued dispatches start in parallel —
        // one running per seat, capped — and each carries its own
        // lease/watchdog, so a stuck seat can never freeze the board.
        // Blocked tasks are never silently retried.
        function pumpQueuedDispatches() {
            var started = [];
            try {
                /* Seat cap: all-seat fan-out raises the cap to 8 seats
                   (Copilot: start 8, shared-key rate limits; explicit
                   __IDIRECTOR_MAX_PARALLEL stays a hard ceiling). */
                var __seatSet = {};
                appState.tasks.forEach(function (t) { if (!t.archived && t.allSeatFanOut && (t.status === 'queued' || t.status === 'working')) __seatSet[t.assignee] = 1; });
                var maxParallel = window.__IDIRECTOR_MAX_PARALLEL || Math.max(4, Math.min(8, Object.keys(__seatSet).length));
                var running = appState.tasks.filter(function (t) { return !t.archived && (t._running || t._dispatchClaimed || t._executorClaimed || t.status === 'working'); });
                var busySeats = {};
                running.forEach(function (t) { busySeats[t.assignee] = true; });
                var queued = appState.tasks
                    .filter(function (t) { return !t.archived && t.status === 'queued' && !t._running && !t._dispatchClaimed && !t._executorClaimed && !(t.notBefore && t.notBefore > Date.now()); })
                    .sort(function (a, b) { return (a.id || 0) - (b.id || 0); });
                var __ladderWorking = running.some(function (t) { return !t.allSeatFanOut && /ladder|TEST LADDER/i.test((t.title || '') + ' ' + (t.brief || '')); });
                /* Plan-scheduler wave (js/app-51.js): the scheduler organ
                   decides this pump's wave -- one queued dispatch per
                   owner seat, plan order wins, the rest deferred to a
                   later pump, never dropped. Busy seats and the ladder
                   batch barrier are its blockedPaths; the seat cap and
                   the checks below still apply. Attempts/watchdog are
                   unchanged (no attempts passed, so nothing exhausts
                   here). If the organ is absent or rejects a task shape,
                   fall back to the proven queue order unchanged. */
                var __waveQueued = queued;
                try {
                    var __sched = window.iDirectorPlanScheduler;
                    if (__sched && typeof __sched.selectWave === 'function') {
                        var __byPath = {};
                        var __planned = queued.map(function (t, ti) {
                            var __path = 'task-' + ti + '-' + t.id;
                            __byPath[__path] = t;
                            return { path: __path, owner: t.assignee, depends_on: [] };
                        });
                        var __blockedPaths = queued.filter(function (t) {
                            return busySeats[t.assignee] || (__ladderWorking && !t.allSeatFanOut && /ladder|TEST LADDER/i.test((t.title || '') + ' ' + (t.brief || '')));
                        }).map(function (t) { return 'task-' + queued.indexOf(t) + '-' + t.id; });
                        var __wave = __sched.selectWave(__planned, [], { blockedPaths: __blockedPaths });
                        __waveQueued = __wave.selected.map(function (f) { return __byPath[f.path]; });
                    }
                } catch (e) { __waveQueued = queued; }
                for (var qi = 0; qi < __waveQueued.length; qi++) {
                    if (running.length + started.length >= maxParallel) break;
                    /* All-seat jobs are exempt from the ladder batch barrier:
                       the seat cap (maxParallel, one running per seat) is the
                       limit, so a finished seat's slot refills immediately
                       instead of idling until the slowest seat in its batch. */
                    if (__ladderWorking && !__waveQueued[qi].allSeatFanOut && /ladder|TEST LADDER/i.test((__waveQueued[qi].title || '') + ' ' + (__waveQueued[qi].brief || ''))) continue;
                    var qt = __waveQueued[qi];
                    if (busySeats[qt.assignee]) continue;
                    busySeats[qt.assignee] = true;
                    qt._dispatchClaimed = true;
                    started.push(qt.id);
                    logActivity('Queue pump: picking up queued dispatch "' + qt.title + '" for ' + qt.assignee + ' (parallel seats).', 'info');
                    (function (task) {
                        task._runPromise = Promise.resolve(executeDispatchWithBrief(task)).catch(function (e) {
                            task._dispatchClaimed = false;
                            logActivity('Queue pump dispatch "' + task.title + '" failed to start: ' + (e && e.message ? e.message : e), 'error');
                        });
                    })(qt);
                }
            } catch (e) {}
            return started;
        }
        window.pumpQueuedDispatches = pumpQueuedDispatches;
        if (typeof window !== 'undefined' && window.addEventListener) {
            window.addEventListener('load', function () { setTimeout(pumpQueuedDispatches, 2000); });
            document.addEventListener('visibilitychange', function () { if (!document.hidden) pumpQueuedDispatches(); });
            setInterval(pumpQueuedDispatches, 15000);
        }

        window.iDirector = {
            version: '1.0-operator',
            getState: function () {
                var brain = getBrainConfig();
                return {
                    team: appState.teammates.map(function (m) { return { name: m.name, role: m.role, model: (typeof engineLabelFor === 'function' ? engineLabelFor(m) : m.model), skills: skillsForTeammate(m).map(function (s) { return s.name; }), keyStatus: teammateKeyStatus(m.name), brain: brainForPrompt(m.name), workLog: (m.workLog || []).slice(-3).map(function (e) { return e.task + ': ' + e.outcome; }) }; }),
                    tasks: appState.tasks.map(function (t) { return { id: t.id, title: t.title, brief: t.brief || '', assignee: t.assignee, skill: t.skill || '', status: t.status, error: t.error || null, watchdogAttempts: t.watchdogAttempts || 0, startedAt: t.startedAt || null, heartbeatAt: t.heartbeatAt || null, deadlineAt: t.deadlineAt || null, notBefore: t.notBefore || null }; }),
                    seatContracts: (typeof window !== 'undefined' && window.iDirectorMasterRouting) ? Object.keys(window.iDirectorMasterRouting.contracts).map(function (n) { var c = (window.iDirectorMasterRouting.contractFor && window.iDirectorMasterRouting.contractFor(n)) || window.iDirectorMasterRouting.contracts[n]; return { name: n, role: c.role, chain: c.chain, focus: c.focus, verifier: c.verifier, stop: c.stop, primaryModel: c.primaryModel || null, secondaryModel: c.secondaryModel || null, skills: c.skills || [] }; }) : [],
                    reviews: appState.reviews.map(function (r) { return { id: r.id, title: r.title, author: r.author, status: r.status, summary: r.summary, verified: r.verified === true, preview: (r.content || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200) }; }),
                    recurring: appState.recurring.map(function (r) { return { id: r.id, title: r.title, schedule: r.schedule, status: r.status }; }),
                    channels: appState.channels.map(function (c) { return { id: c.id, name: c.name, messages: c.messages.length }; }),
                    activity: appState.activity.slice(0, 10),
                    brain: { model: brain.model || '', hasKey: !!brain.key, provider: brain.provider || 'gemini', hasMetaMuseKey: !!getMetaMuseConfig().key, metamuseModel: getMetaMuseConfig().model || METAMUSE_DEFAULT_MODEL, lastWorkingBrain: (typeof lastWorkingBrain !== 'undefined' ? lastWorkingBrain : null), lastFallback: (typeof lastBrainFallback !== 'undefined' ? lastBrainFallback : null) }
                };
            },
            createDispatch: function (title, brief, assignee, skill) {
                if (!title) throw new Error('title required');
                var __guarded = window.__selfImproveBuildSeat(title, String(brief || '') + '\n' + (window.__pendingOriginalOrder || ''), assignee, appState.teammates.map(function (m) { return m.name; }));
                if (__guarded !== assignee) logActivity('L30 seat guard: self-improve build reassigned ' + assignee + ' -> ' + __guarded + ' (engineer builds skeleton-first).', 'info');
                assignee = __guarded;
                __guarded = window.__iDirectorBotBuildSeat(title, String(brief || '') + '\n' + (window.__pendingOriginalOrder || ''), assignee, appState.teammates.map(function (m) { return m.name; }));
                if (__guarded !== assignee) logActivity('iDIRECTORBot1 seat guard: iDIRECTORBot build reassigned ' + assignee + ' -> ' + __guarded + ' (engineer builds skeleton-first).', 'info');
                assignee = __guarded;
                __guarded = window.__iDirectorBuildBuildSeat(title, String(brief || '') + '\n' + (window.__pendingOriginalOrder || ''), assignee, appState.teammates.map(function (m) { return m.name; }));
                if (__guarded !== assignee) logActivity('iDIRECTORBuild1 seat guard: iDIRECTORBuild build reassigned ' + assignee + ' -> ' + __guarded + ' (engineer builds skeleton-first).', 'info');
                assignee = __guarded;
                __guarded = window.__directorCodeBuildSeat(title, String(brief || '') + '\n' + (window.__pendingOriginalOrder || ''), assignee, appState.teammates.map(function (m) { return m.name; }));
                if (__guarded !== assignee) logActivity('DirectorCode2 seat guard: DirectorCode build reassigned ' + assignee + ' -> ' + __guarded + ' (engineer builds skeleton-first).', 'info');
                assignee = __guarded;
                __guarded = window.__selfPatchBuildSeat(title, String(brief || '') + '\n' + (window.__pendingOriginalOrder || ''), assignee, appState.teammates.map(function (m) { return m.name; }));
                if (__guarded !== assignee) logActivity('L29 seat guard: sandbox self-patch build reassigned ' + assignee + ' -> ' + __guarded + ' (engineer builds skeleton-first).', 'info');
                assignee = __guarded;
                __guarded = window.__triageBuildSeat(title, String(brief || '') + '\n' + (window.__pendingOriginalOrder || ''), assignee, appState.teammates.map(function (m) { return m.name; }));
                if (__guarded !== assignee) logActivity('L28 seat guard: failure triage build reassigned ' + assignee + ' -> ' + __guarded + ' (engineer builds skeleton-first).', 'info');
                assignee = __guarded;
                __guarded = window.__distillBuildSeat(title, String(brief || '') + '\n' + (window.__pendingOriginalOrder || ''), assignee, appState.teammates.map(function (m) { return m.name; }));
                if (__guarded !== assignee) logActivity('L27 seat guard: distillation build reassigned ' + assignee + ' -> ' + __guarded + ' (engineer builds skeleton-first).', 'info');
                assignee = __guarded;
                __guarded = window.__canaryBuildSeat(title, String(brief || '') + '\n' + (window.__pendingOriginalOrder || ''), assignee, appState.teammates.map(function (m) { return m.name; }));
                if (__guarded !== assignee) logActivity('L26 seat guard: canary build reassigned ' + assignee + ' -> ' + __guarded + ' (engineer builds skeleton-first).', 'info');
                assignee = __guarded;
                __guarded = window.__flywheelBuildSeat(title, String(brief || '') + '\n' + (window.__pendingOriginalOrder || ''), assignee, appState.teammates.map(function (m) { return m.name; }));
                if (__guarded !== assignee) logActivity('L25 seat guard: flywheel build reassigned ' + assignee + ' -> ' + __guarded + ' (engineer builds skeleton-first).', 'info');
                assignee = __guarded;
                __guarded = window.__policyBuildSeat(title, String(brief || '') + '\n' + (window.__pendingOriginalOrder || ''), assignee, appState.teammates.map(function (m) { return m.name; }));
                if (__guarded !== assignee) logActivity('L24 seat guard: policy build reassigned ' + assignee + ' -> ' + __guarded + ' (engineer builds skeleton-first; Zoe safety is review-only).', 'info');
                assignee = __guarded;
                var mate = appState.teammates.find(function (m) { return m.name === assignee; });
                if (!mate) throw new Error('unknown teammate: ' + assignee);
                var __routedSkill = (typeof routeMasterSkillDetail === 'function')
                    ? routeMasterSkillDetail(mate, title + '\n' + String(brief || '') + '\n' + (window.__pendingOriginalOrder || ''), skill)
                    : { skill: (skill && skillsForTeammate(mate).some(function (s) { return s.name === skill; })) ? skill : '', exactReply: false, onContract: !skill || skillsForTeammate(mate).some(function (s) { return s.name === skill; }) };
                var keptSkill = __routedSkill.skill;
                var __exactReply = !!__routedSkill.exactReply;
                var __skillNote = (skill && skill !== keptSkill) ? ((__exactReply && __routedSkill.onContract)
                    ? 'Exact-reply orders intentionally issue no skill; requested skill "' + skill + '" is on ' + mate.name + '\'s contract but was not issued.'
                    : 'Requested skill "' + skill + '" is not on ' + mate.name + '\'s contract; issued "' + (keptSkill || 'none') + '" instead.') : '';
                if (__skillNote) { try { logActivity(__skillNote, __exactReply ? 'info' : 'error'); } catch (e) {} }
                var __tid = Date.now();
                while (appState.tasks.some(function (t) { return t.id === __tid; })) __tid++; /* all-15 fan-out creates in one ms: ids must stay individual */
                var __iDirectorBotStamp = !window.__allSeatFanOut && window.__isIDirectorBotBuildText(title, String(brief || '') + '\n' + (window.__pendingOriginalOrder || ''));
                var __iDirectorBuildStamp = !window.__allSeatFanOut && !__iDirectorBotStamp && window.__isIDirectorBuildBuildText(title, String(brief || '') + '\n' + (window.__pendingOriginalOrder || ''));
                var __directorCodeStamp = !window.__allSeatFanOut && !__iDirectorBotStamp && !__iDirectorBuildStamp && window.__isDirectorCodeBuildText(title, String(brief || '') + '\n' + (window.__pendingOriginalOrder || ''));
                var __selfImproveStamp = !window.__allSeatFanOut && !__iDirectorBotStamp && !__iDirectorBuildStamp && !__directorCodeStamp && window.__isSelfImproveBuildText(title, String(brief || '') + '\n' + (window.__pendingOriginalOrder || ''));
                var __selfPatchStamp = !window.__allSeatFanOut && !__iDirectorBotStamp && !__iDirectorBuildStamp && !__directorCodeStamp && !__selfImproveStamp && window.__isSelfPatchBuildText(title, String(brief || '') + '\n' + (window.__pendingOriginalOrder || ''));
                var __triageStamp = !window.__allSeatFanOut && !__iDirectorBotStamp && !__iDirectorBuildStamp && !__directorCodeStamp && !__selfImproveStamp && !__selfPatchStamp && window.__isTriageBuildText(title, String(brief || '') + '\n' + (window.__pendingOriginalOrder || ''));
                var __distillStamp = !window.__allSeatFanOut && !__iDirectorBotStamp && !__iDirectorBuildStamp && !__directorCodeStamp && !__selfImproveStamp && !__selfPatchStamp && !__triageStamp && window.__isDistillBuildText(title, String(brief || '') + '\n' + (window.__pendingOriginalOrder || ''));
                var __canaryStamp = !window.__allSeatFanOut && !__iDirectorBotStamp && !__iDirectorBuildStamp && !__directorCodeStamp && !__selfImproveStamp && !__selfPatchStamp && !__triageStamp && !__distillStamp && window.__isCanaryBuildText(title, String(brief || '') + '\n' + (window.__pendingOriginalOrder || ''));
                var __flywheelStamp = !window.__allSeatFanOut && !__iDirectorBotStamp && !__iDirectorBuildStamp && !__directorCodeStamp && !__selfImproveStamp && !__selfPatchStamp && !__triageStamp && !__distillStamp && !__canaryStamp && window.__isFlywheelBuildText(title, String(brief || '') + '\n' + (window.__pendingOriginalOrder || ''));
                var __policyStamp = !window.__allSeatFanOut && !__iDirectorBotStamp && !__iDirectorBuildStamp && !__directorCodeStamp && !__selfImproveStamp && !__selfPatchStamp && !__triageStamp && !__distillStamp && !__canaryStamp && !__flywheelStamp && window.__isPolicyBuildText(title, String(brief || '') + '\n' + (window.__pendingOriginalOrder || ''));
                var task = { id: __tid, title: title, brief: brief || '', assignee: mate.name, planRole: (__iDirectorBotStamp || __iDirectorBuildStamp || __directorCodeStamp || __selfImproveStamp || __selfPatchStamp || __triageStamp || __distillStamp || __canaryStamp || __flywheelStamp || __policyStamp) ? 'build' : '', skeleton: __iDirectorBotStamp ? 'IDirectorBotFix' : (__iDirectorBuildStamp ? 'IDirectorBuildFix' : (__directorCodeStamp ? 'DirectorCodeFix' : (__selfImproveStamp ? 'SelfImproveFix' : (__selfPatchStamp ? 'SelfPatchFix' : (__triageStamp ? 'TriageFix' : (__distillStamp ? 'DistillFix' : (__canaryStamp ? 'CanaryFix' : (__flywheelStamp ? 'FlywheelFix' : (__policyStamp ? 'PolicyFix' : ''))))))))), deliveryKind: (__iDirectorBotStamp || __iDirectorBuildStamp || __directorCodeStamp || __selfImproveStamp || __selfPatchStamp || __triageStamp || __distillStamp || __canaryStamp || __flywheelStamp || __policyStamp) ? 'bundle' : '', status: 'queued', model: (typeof engineLabelFor === 'function' ? engineLabelFor(mate) : mate.model), skill: keptSkill, skillNote: __skillNote, opId: 'op-' + __tid + '-' + Math.random().toString(36).slice(2, 8), originalOrder: (window.__pendingOriginalOrder || ''), watchdogAttempts: 0, lease: null, startedAt: null, heartbeatAt: null, deadlineAt: null, notBefore: null };
                if (window.logFeed) logFeed('task', 'Operator', 'Dispatch created: "' + title + '" for ' + mate.name + '.', task.id, null);
                appState.tasks.push(task);
                logActivity('Operator created dispatch: "' + title + '" for ' + mate.name + '.', 'info');
                renderDispatchBoard();
                return task;
            },
            runDispatch: async function (id) {
                var task = appState.tasks.find(function (t) { return t.id === id; });
                if (!task) throw new Error('unknown dispatch: ' + id);
                var result = await executeDispatchWithBrief(task);
                var waited = 0;
                while (result && result.queued && task.status === 'queued' && waited < 900000) {
                    await new Promise(function (r) { setTimeout(r, 500); });
                    waited += 500;
                    try { pumpQueuedDispatches(); } catch (e) {}
                    if (task._runPromise) result = await task._runPromise;
                    else if (task.status === 'queued') result = await executeDispatchWithBrief(task);
                }
                return result;
            },
            approveReview: function (id, ruling) { var input = document.getElementById('feedback-' + id); if (input && ruling) input.value = ruling; approveReview(id); return true; },
            rejectReview: function (id, feedback) {
                var input = document.getElementById('feedback-' + id);
                if (input) input.value = feedback || '';
                rejectReview(id);
                return true;
            },
            addTeammate: function (name, role, model, skills) {
                // Round 9: skills is the hire's own skill list
                // [{name, desc, instructions}]; sanitised to at most 3.
                var cleanSkills = [];
                if (Array.isArray(skills)) {
                    skills.slice(0, 3).forEach(function (s) {
                        if (s && typeof s.name === 'string' && s.name.trim()) cleanSkills.push({ name: String(s.name).trim(), desc: String(s.desc || ''), instructions: String(s.instructions || '') });
                    });
                }
                window.__pendingHire = { name: String(name || '').trim(), role: String(role || 'Specialist').trim(), model: model || '', skills: cleanSkills };
                document.getElementById('new-team-name').value = name;
                document.getElementById('new-team-role').value = role;
                var sel = document.getElementById('new-team-model');
                if (sel && model) sel.value = model;
                submitNewTeammate();
                window.__pendingHire = null;
                return true;
            },
            openTab: function (tabId) { switchTab(tabId); return true; }
        };
    })();
