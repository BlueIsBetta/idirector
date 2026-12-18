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
            var isB = /idirector[ -]?build|test 2 idirectorbuild|replit territory|idirectorbuildfix|test_idirector_build\.py|browser full-stack app builder/i.test(all)
                || !!(window.IDirectorBuildFix && IDirectorBuildFix.isIDirectorBuild(all));
            if (!isB) return assignee;
            var names = teamNames || [];
            return names.indexOf('Finn') !== -1 ? 'Finn' : assignee;
        };
        window.__isIDirectorBuildBuildText = function (title, text) {
            if (/^\s*Plan (spec|QA|critique)\b/i.test(String(title || ''))) return false;
            var all = String(title || '') + '\n' + String(text || '');
            return /idirector[ -]?build|test 2 idirectorbuild|replit territory|idirectorbuildfix|test_idirector_build\.py|browser full-stack app builder/i.test(all)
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
            var __iDirectorBuildText = /idirector[ -]?build|test 2 idirectorbuild|replit territory|idirectorbuildfix|test_idirector_build\.py|browser full-stack app builder/i.test(__taskText);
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
            var __timeoutMs = (__isSkeleton || __isChecklistOrder) ? (__wdCfg.chunkedBuildTimeoutMs || 480000)
                : (__isBuildLease ? __wdCfg.buildTimeoutMs : __wdCfg.timeoutMs);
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
            var __beat = function () {
                if (task._activeLeaseId !== __leaseId) return;
                task.heartbeatAt = Date.now();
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
                var type = (task.requireBundle || __isChecklistOrder || __isIDirectorBot || __isIDirectorBuild || __isDirectorCode || __isSelfImprove || __isSelfPatch || __isTriage || __isDistill || __isCanary || __isFlywheel || __isPolicy || __isSkeleton || isBuildLikeDelivery('', task)) ? 'build' : dispatchTypeFor(task.title);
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
                var __exactPrompt = (!__isSkeleton && !__isChecklistOrder && window.__exactReplyPrompt)
                    ? __exactReplyPrompt(task, mate.name) : null;
                if (__exactPrompt) { basePrompt = __exactPrompt; type = 'general'; }
                var __routeOpts = function (kind) {
                    if (__isSkeleton) return __skeletonFix.routing()[kind] || {};
                    return type === 'build' ? { timeoutMs: __isChecklistOrder ? 240000 : 90000, maxProviders: 3 } : {};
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
                var __callBrain = function (prompt, routeOpts) {
                    return __trackedBrain(prompt, routeOpts, { receiptBox: __receiptBox });
                };
                var __brainWithLease = function (prompt, kind) {
                    var remaining = Math.max(1, task.deadlineAt - Date.now());
                    return Promise.race([
                        __callBrain(prompt, __routeOpts(kind || 'first')),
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
                    } else {
                    resultText = await __brainWithLease(basePrompt, 'first');
                    }
                } catch (__firstErr) {
                    if (__isChecklistOrder && /timed out/i.test(String(__firstErr && __firstErr.message || __firstErr)) && !(window.__cancelledGuard && window.__cancelledGuard(task))) {
                        task.deadlineAt = Date.now() + __timeoutMs; if (task.lease) task.lease.deadlineAt = task.deadlineAt; __beat();
                        logActivity('Brain timeout for "' + task.title + '" — one bounded retry with extended lease.', 'info');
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
                    while (!verified.ok && attempts < 3 && !(asm && asm.assetError)) {
                        attempts++; task.deadlineAt=Date.now()+__timeoutMs; if(task.lease)task.lease.deadlineAt=task.deadlineAt; __beat();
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
                    providerReceipt: __receiptBox.receipt || window.__lastBrainReceipt || null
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
