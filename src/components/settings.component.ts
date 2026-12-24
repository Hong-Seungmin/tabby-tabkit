import { Component } from '@angular/core'
import { AppService, BaseTabComponent, ConfigService } from 'tabby-core'
import { AutoGroupConfig, AutoGroupRule, GroupTab, SavedGroup, TabKitConfig, ToolbarConfig } from '../models'
import { GroupActionsService } from '../services/groupActions.service'
import { GroupRuntimeService } from '../services/groupRuntime.service'
import { GroupStoreService } from '../services/groupStore.service'
import { GroupTransferService } from '../services/groupTransfer.service'
import { SessionHistoryEntry, SessionRestoreService } from '../services/sessionRestore.service'
import { AUTO_GROUP_FIELDS, AutoGroupService, compile } from '../services/autoGroup.service'
import { WorkspaceService } from '../services/workspace.service'
import { NotifierService } from '../services/notifier.service'
import { serverInfoExamples } from '../services/serverInfo.service'
import { ServerInfoConfig } from '../models'
import { COPY_PRESETS, TOOLBAR_PRESETS, TOOLBAR_VARIABLES, ToolbarNameService } from '../services/toolbarName.service'
import { GROUP_COLOR_KEYS, GROUP_COLORS, needsStandby, uid } from '../util'
import { I18nKey, t as tr } from '../i18n'
import { formatTime } from '../services/sessionRestore.service'

/**
 * Settings → TabKit. "일반"(시작·세션), "탭 그룹", "알림", "툴바" 탭으로 나눈다.
 * 글자는 모두 번역 함수 t(key)로 보인다 (src/i18n).
 * 주의: 템플릿 안에 중괄호를 그대로 쓰면 Angular가 ICU 문법으로 해석해 Tabby 시작이 실패한다 (CI 템플릿 검사).
 */
@Component({
    selector: 'tabkit-settings',
    template: `
<div class="tk-settings">
    <h3 class="mb-3">TabKit</h3>
    <ul class="nav nav-tabs mb-3">
        <li class="nav-item"><a class="nav-link" href="#" [class.active]="section === 'general'" (click)="$event.preventDefault(); section = 'general'">{{ t('s.tab.general') }}</a></li>
        <li class="nav-item"><a class="nav-link" href="#" [class.active]="section === 'groups'" (click)="$event.preventDefault(); section = 'groups'">{{ t('s.tab.groups') }}</a></li>
        <li class="nav-item"><a class="nav-link" href="#" [class.active]="section === 'notifications'" (click)="$event.preventDefault(); section = 'notifications'">{{ t('s.tab.notifications') }}</a></li>
        <li class="nav-item"><a class="nav-link" href="#" [class.active]="section === 'toolbar'" (click)="$event.preventDefault(); section = 'toolbar'">{{ t('s.tab.toolbar') }}</a></li>
    </ul>

    <!-- ============================== general ============================== -->
    <div *ngIf="section === 'general'">
        <div class="alert alert-info" *ngIf="builtinRestore" [innerHTML]="t('s.builtinRestore')"></div>
        <div class="form-line" [class.tk-disabled]="builtinRestore">
            <div class="header">
                <div class="title">{{ t('s.startup.title') }}</div>
                <div class="description">{{ t('s.startup.desc') }}</div>
            </div>
            <select class="form-control" [(ngModel)]="cfg.startupAction" (ngModelChange)="save()" [disabled]="builtinRestore" [title]="startupHelp(cfg.startupAction)">
                <option value="restore" [title]="startupHelp('restore')">{{ t('startup.restoreLast') }}</option>
                <option value="open-groups" [title]="startupHelp('open-groups')">{{ t('s.startup.openGroups') }}</option>
                <option value="ask" [title]="startupHelp('ask')">{{ t('s.startup.ask') }}</option>
                <option value="none" [title]="startupHelp('none')">{{ t('s.startup.none') }}</option>
            </select>
        </div>
        <div class="form-line tk-startup-groups" *ngIf="cfg.startupAction === 'open-groups'" [class.tk-disabled]="builtinRestore">
            <div class="header">
                <div class="title">{{ t('s.startupGroups.title') }}</div>
                <div class="description">{{ t('s.startupGroups.desc') }}</div>
            </div>
            <div class="tk-list">
                <!-- enabled groups: drag to change the opening order -->
                <div cdkDropList class="tk-drop" (cdkDropListDropped)="dropStartup($event)" [cdkDropListDisabled]="builtinRestore">
                    <div class="d-flex align-items-center tk-row tk-drag-row" *ngFor="let g of enabledStartup(); let i = index" cdkDrag cdkDragLockAxis="y">
                        <span class="tk-handle" cdkDragHandle [title]="t('s.dragToReorder')">⠿</span>
                        <span class="tk-order">{{ i + 1 }}</span>
                        <toggle [ngModel]="true" (ngModelChange)="toggleStartupGroup(g)" [disabled]="builtinRestore"></toggle>
                        <span class="tk-dot" [style.background]="g.color"></span>
                        <span class="tk-grow">{{ g.name }}</span>
                    </div>
                </div>
                <!-- disabled groups -->
                <div class="d-flex align-items-center tk-row tk-off-row" *ngFor="let g of disabledStartup()">
                    <span class="tk-handle tk-handle-off">⠿</span>
                    <span class="tk-order"></span>
                    <toggle [ngModel]="false" (ngModelChange)="toggleStartupGroup(g)" [disabled]="builtinRestore"></toggle>
                    <span class="tk-dot" [style.background]="g.color"></span>
                    <span class="tk-grow text-muted">{{ g.name }}</span>
                </div>
                <span *ngIf="!store.saved.length" class="text-muted">{{ t('s.noSavedGroups') }}</span>
            </div>
        </div>

        <h5 class="mt-4">{{ t('common.workspaces') }}</h5>
        <div class="text-muted mb-2">{{ t('s.ws.desc') }}</div>
        <div *ngIf="!workspaces.list.length" class="text-muted mb-2">{{ t('s.ws.none') }}</div>
        <div class="d-flex align-items-center tk-row mb-1 tk-ws" *ngFor="let w of workspaces.list">
            <input class="form-control tk-name" [value]="w.name" (change)="workspaces.rename(w.id, $any($event.target).value)" [title]="t('s.ws.nameTitle')">
            <span class="text-muted tk-grow tk-small">{{ workspaces.describe(w) }} · {{ savedAtText(w.savedAt) }}</span>
            <button class="btn btn-link btn-sm" (click)="workspaces.open(w.id)">{{ t('s.open') }}</button>
            <button class="btn btn-link btn-sm" (click)="overwriteWorkspace(w.id)" [title]="t('s.ws.overwriteTitle')">{{ t('s.ws.overwrite') }}</button>
            <button class="btn btn-link btn-sm text-danger" (click)="removeWorkspace(w.id)">{{ t('common.delete') }}</button>
        </div>
        <button class="btn btn-secondary btn-sm mt-1" (click)="workspaces.saveWithPrompt()" [disabled]="!app.tabs.length">{{ t('s.ws.save') }}</button>

        <h5 class="mt-4">{{ t('s.history.title') }}</h5>
        <div class="text-muted mb-2">{{ historyDesc() }}</div>
        <div *ngIf="!history.length" class="text-muted">{{ t('s.history.none') }}</div>
        <div class="d-flex align-items-center tk-row mb-1" *ngFor="let h of history; let k = index">
            <span class="tk-mono">{{ h.savedAt | date:'yyyy-MM-dd HH:mm:ss' }}</span>
            <span class="text-muted tk-grow">{{ historyText(h) }}</span>
            <button class="btn btn-link btn-sm text-danger" (click)="removeHistory(k)">{{ t('s.remove') }}</button>
        </div>
        <h5 class="mt-4">{{ t('s.transfer.title') }}</h5>
        <div class="text-muted mb-2">{{ t('s.transfer.desc') }} <code>{{ profileExample() }}</code></div>
        <div class="d-flex tk-row mb-2">
            <button class="btn btn-secondary btn-sm" (click)="transfer.exportToFile()">{{ t('s.transfer.exportFile') }}</button>
            <button class="btn btn-secondary btn-sm" (click)="transfer.copyToClipboard()">{{ t('s.transfer.copyClipboard') }}</button>
            <button class="btn btn-secondary btn-sm" (click)="transfer.importFromFile()">{{ t('s.transfer.importFile') }}</button>
            <button class="btn btn-secondary btn-sm" (click)="transfer.importFromClipboard()">{{ t('s.transfer.importClipboard') }}</button>
            <button class="btn btn-secondary btn-sm" (click)="transfer.createFromProfileGroup()">{{ t('s.transfer.fromProfileGroup') }}</button>
        </div>
    </div>

    <!-- ============================== tab groups ============================== -->
    <div *ngIf="section === 'groups'">
        <div class="form-line">
            <div class="header">
                <div class="title">{{ t('s.saveOnExit.title') }}</div>
                <div class="description">{{ t('s.saveOnExit.desc') }}</div>
            </div>
            <toggle [(ngModel)]="cfg.saveGroupsOnExit" (ngModelChange)="save()"></toggle>
        </div>
        <div class="form-line">
            <div class="header">
                <div class="title">{{ t('s.connectOnActivate.title') }}</div>
                <div class="description">{{ t('s.connectOnActivate.desc') }}</div>
            </div>
            <toggle [(ngModel)]="cfg.connectOnActivate" (ngModelChange)="save()"></toggle>
        </div>
        <div class="form-line">
            <div class="header">
                <div class="title">{{ t('s.dragByHead.title') }}</div>
                <div class="description">{{ t('s.dragByHead.desc') }}</div>
            </div>
            <toggle [(ngModel)]="cfg.dragGroupByHead" (ngModelChange)="save()"></toggle>
        </div>

        <h5 class="mt-4">{{ t('s.ag.title') }}</h5>
        <div class="form-line">
            <div class="header">
                <div class="title">{{ t('s.ag.toggle') }}</div>
                <div class="description">{{ t('s.ag.desc') }}</div>
            </div>
            <toggle [(ngModel)]="ag.enabled" (ngModelChange)="save()"></toggle>
        </div>
        <div [class.tk-disabled]="!ag.enabled">
            <div class="d-flex align-items-center tk-row mb-1 tk-rule" *ngFor="let r of ag.rules; let i = index">
                <toggle [(ngModel)]="r.enabled" (ngModelChange)="save()" [title]="t('s.ag.ruleEnabled')"></toggle>
                <select class="form-control tk-field" [(ngModel)]="r.field" (ngModelChange)="save()" [title]="t('s.ag.field')">
                    <option *ngFor="let f of autoFields" [ngValue]="f.value">{{ t(f.label) }}</option>
                </select>
                <input class="form-control tk-grow tk-mono" [(ngModel)]="r.pattern" (change)="save()" [class.is-invalid]="!patternValid(r.pattern)" [placeholder]="t('s.ag.patternPlaceholder')" [title]="t('s.ag.patternTitle')">
                <span class="tk-small">→</span>
                <input class="form-control tk-group-name" [(ngModel)]="r.group" (change)="save()" [attr.list]="'tk-group-names'" [placeholder]="t('common.groupName')">
                <span class="tk-small text-muted tk-match" [title]="ruleMatchTitle(r)">{{ ruleMatchText(r) }}</span>
                <button class="btn btn-link btn-sm" [disabled]="i === 0" (click)="moveRule(i, -1)" [title]="t('s.moveUpFirst')">▲</button>
                <button class="btn btn-link btn-sm" [disabled]="i === ag.rules.length - 1" (click)="moveRule(i, 1)" [title]="t('s.moveDown')">▼</button>
                <button class="btn btn-link btn-sm text-danger" (click)="removeRule(i)" [title]="t('common.delete')">✕</button>
            </div>
            <datalist id="tk-group-names"><option *ngFor="let g of store.saved" [value]="g.name"></option></datalist>
            <button class="btn btn-secondary btn-sm mt-1" (click)="addRule()">{{ t('s.addRule') }}</button>
            <div class="tk-small text-muted mt-1">{{ t('s.ag.countHint') }}</div>
        </div>

        <h5 class="mt-4">{{ t('s.saved.title') }}</h5>
        <div class="text-muted mb-2">{{ t('s.saved.desc') }}</div>
        <div *ngIf="!store.saved.length" class="text-muted">{{ t('s.saved.none') }}</div>

        <div cdkDropList class="tk-drop" (cdkDropListDropped)="dropSaved($event)">
        <div class="card mb-2 tk-saved-card" *ngFor="let g of store.saved; let i = index; trackBy: trackById" cdkDrag cdkDragLockAxis="y">
            <div class="card-body p-2">
                <div class="d-flex align-items-center tk-row">
                    <span class="tk-handle" cdkDragHandle [title]="t('s.saved.dragTitle')">⠿</span>
                    <span class="tk-slot">{{ i < 9 ? i + 1 : '' }}</span>
                    <select class="form-control tk-color" [ngModel]="g.color" (ngModelChange)="setGroupColor(g, $event)" [style.border-left]="'6px solid ' + g.color">
                        <option *ngFor="let c of colors; let ci = index" [value]="c" [style.color]="c">● {{ colorName(ci) }}</option>
                    </select>
                    <input class="form-control tk-name" [value]="g.name" (change)="renameGroup(g, $any($event.target).value)">
                    <button class="btn btn-link" [class.text-warning]="g.favorite" (click)="patch(g, { favorite: !g.favorite })" [title]="t('s.favorite')">{{ g.favorite ? '★' : '☆' }}</button>
                    <span class="text-muted tk-small">{{ savedGroupStatus(g) }}</span>
                    <button class="btn btn-link btn-sm" (click)="expanded[g.id] = !expanded[g.id]">{{ expanded[g.id] ? t('s.collapse') : t('s.editTabs') }}</button>
                    <button class="btn btn-link btn-sm" (click)="duplicate(g)">{{ t('s.duplicate') }}</button>
                    <button class="btn btn-link btn-sm text-danger" (click)="remove(g)">{{ t('common.delete') }}</button>
                </div>
                <div *ngIf="expanded[g.id]" class="mt-2 tk-tabs">
                    <div class="d-flex align-items-center tk-row mb-1" *ngFor="let tab of g.tabs; let j = index">
                        <span class="tk-swatch" [style.background]="tab.token.tabColor || 'transparent'"></span>
                        <input class="form-control tk-tab-title" [value]="tabTitle(tab)" (change)="renameTab(g, j, $any($event.target).value)" [placeholder]="t('s.tab.autoTitle')" [title]="t('s.tab.titleTitle')">
                        <select class="form-control tk-tab-color" [ngModel]="tab.token.tabColor || ''" (ngModelChange)="recolorTab(g, j, $event)" [style.color]="tab.token.tabColor || null" [title]="t('s.tab.color')">
                            <option value="" style="color: inherit">{{ t('s.tab.noColor') }}</option>
                            <option *ngFor="let c of colors; let ci = index" [value]="c" [style.color]="c">● {{ colorName(ci) }}</option>
                            <option *ngIf="tab.token.tabColor && !colors.includes(tab.token.tabColor)" [value]="tab.token.tabColor" [style.color]="tab.token.tabColor">● {{ t('common.custom') }}</option>
                        </select>
                        <span class="text-muted tk-small">{{ describe(tab) }}</span>
                        <select class="form-control tk-connect" [ngModel]="tab.connect" (ngModelChange)="patchTab(g, j, { connect: $event })" [disabled]="!needsConnect(tab)" [title]="connectTitle(tab)">
                            <option value="on-activate" [title]="connectHelp('on-activate')">{{ t('s.connectOnActivate.title') }}</option>
                            <option value="immediate" [title]="connectHelp('immediate')">{{ t('s.tab.immediate') }}</option>
                        </select>
                        <button class="btn btn-link btn-sm" [disabled]="j === 0" (click)="moveTab(g, j, -1)">▲</button>
                        <button class="btn btn-link btn-sm" [disabled]="j === g.tabs.length - 1" (click)="moveTab(g, j, 1)">▼</button>
                        <button class="btn btn-link btn-sm text-danger" (click)="removeTab(g, j)">{{ t('s.tab.remove') }}</button>
                    </div>
                </div>
            </div>
        </div>

        </div>

    </div>

    <!-- ============================== notifications ============================== -->
    <div *ngIf="section === 'notifications'">
        <h5>{{ t('s.nt.common') }}</h5>
        <div class="text-muted mb-2">{{ t('s.nt.commonDesc') }}</div>
        <div class="form-line">
            <div class="header">
                <div class="title">{{ t('s.run.method') }}</div>
                <div class="description">{{ cfg.notifications.method === 'tabby' ? t('s.run.tabbyDesc') : t('s.run.systemDesc') }}</div>
            </div>
            <select class="form-control" [(ngModel)]="cfg.notifications.method" (ngModelChange)="save()">
                <option value="system">{{ t('s.run.system') }}</option>
                <option value="tabby">{{ t('s.run.tabby') }}</option>
            </select>
        </div>
        <ng-container *ngIf="cfg.notifications.method === 'tabby'">
            <div class="form-line">
                <div class="header">
                    <div class="title">{{ t('s.run.sound') }}</div>
                </div>
                <toggle [(ngModel)]="cfg.notifications.sound" (ngModelChange)="save()"></toggle>
            </div>
            <div class="form-line" *ngIf="cfg.notifications.sound">
                <div class="header">
                    <div class="title">{{ t('s.run.volume') }}</div>
                    <div class="description">{{ t('s.run.volumeDesc') }}</div>
                </div>
                <div class="d-flex align-items-center tk-volume">
                    <input type="range" min="0" max="100" step="5" [(ngModel)]="cfg.notifications.volume" (change)="save(); notifier.previewSound()">
                    <span>{{ cfg.notifications.volume }}%</span>
                </div>
            </div>
        </ng-container>
        <button class="btn btn-secondary btn-sm mt-2" (click)="notifier.test()">{{ t('s.run.test') }}</button>

        <h5 class="mt-4">{{ t('s.run.title') }}</h5>
        <div class="text-muted mb-2">{{ t('s.run.desc') }}</div>
        <div class="form-line">
            <div class="header">
                <div class="title">{{ t('s.run.showRunning') }}</div>
                <div class="description">{{ t('s.run.showRunningDesc') }}</div>
            </div>
            <toggle [(ngModel)]="cfg.runState.showRunning" (ngModelChange)="save()"></toggle>
        </div>
        <div class="form-line">
            <div class="header">
                <div class="title">{{ t('s.run.showWaiting') }}</div>
                <div class="description">{{ t('s.run.showWaitingDesc') }}</div>
            </div>
            <toggle [(ngModel)]="cfg.runState.showWaiting" (ngModelChange)="save()"></toggle>
        </div>
        <div class="form-line">
            <div class="header">
                <div class="title">{{ t('s.run.showDone') }}</div>
                <div class="description">{{ t('s.run.showDoneDesc') }}</div>
            </div>
            <toggle [(ngModel)]="cfg.runState.showDone" (ngModelChange)="save()"></toggle>
        </div>
        <div class="form-line">
            <div class="header">
                <div class="title">{{ t('s.run.showElapsed') }}</div>
                <div class="description">{{ t('s.run.showElapsedDesc') }}</div>
            </div>
            <toggle [(ngModel)]="cfg.runState.showElapsed" (ngModelChange)="save()"></toggle>
        </div>
        <div class="form-line">
            <div class="header">
                <div class="title">{{ t('s.run.notify') }}</div>
                <div class="description">{{ t('s.run.notifyDesc') }}</div>
            </div>
            <toggle [(ngModel)]="cfg.runState.notify" (ngModelChange)="save()"></toggle>
        </div>
        <div class="form-line">
            <div class="header">
                <div class="title">{{ t('s.run.notifyWaiting') }}</div>
                <div class="description">{{ t('s.run.notifyWaitingDesc') }}</div>
            </div>
            <toggle [(ngModel)]="cfg.runState.notifyWaiting" (ngModelChange)="save()"></toggle>
        </div>
        <div class="form-line">
            <div class="header">
                <div class="title">{{ t('s.run.minSeconds') }}</div>
                <div class="description">{{ t('s.run.minSecondsDesc') }}</div>
            </div>
            <input type="number" min="1" class="form-control tk-num" [(ngModel)]="cfg.runState.notifyMinSeconds" (ngModelChange)="save()">
        </div>
        <div class="form-line">
            <div class="header">
                <div class="title">{{ t('s.run.confirmClose') }}</div>
                <div class="description">{{ t('s.run.confirmCloseDesc') }}</div>
            </div>
            <toggle [(ngModel)]="cfg.runState.confirmClose" (ngModelChange)="save()"></toggle>
        </div>
    </div>

    <!-- ============================== toolbar ============================== -->
    <div *ngIf="section === 'toolbar'">
        <div class="text-muted mb-1">{{ t('s.tb.intro') }}</div>
        <div class="text-muted mb-3" [innerHTML]="t('s.tb.intro2')"></div>
        <div class="form-line">
            <div class="header">
                <div class="title">{{ t('s.tb.enable') }}</div>
                <div class="description">{{ t('s.tb.enableDesc') }}</div>
            </div>
            <toggle [(ngModel)]="tb.enabled" (ngModelChange)="saveToolbar()"></toggle>
        </div>

        <div [class.tk-disabled]="!tb.enabled">
            <h5 class="mt-3">{{ t('s.tb.defaultName') }}</h5>
            <div class="d-flex align-items-center tk-row mb-2">
                <select class="form-control tk-preset" [ngModel]="presetOf(tb.format)" (ngModelChange)="setPreset($event)" [disabled]="!tb.enabled">
                    <option *ngFor="let p of presets" [ngValue]="p.value">{{ t(p.label) }}</option>
                    <option [ngValue]="customPreset">{{ t('common.custom') }}</option>
                </select>
                <input class="form-control tk-grow tk-mono" *ngIf="presetOf(tb.format) === customPreset" [(ngModel)]="tb.format" (ngModelChange)="previewToolbar()" (change)="saveToolbar()" [disabled]="!tb.enabled" [placeholder]="formatPlaceholder()">
            </div>
            <div class="tk-small text-muted mb-1">
                {{ t('s.tb.vars') }}
                <span *ngFor="let v of toolbarVars" class="me-2"><code>{{ v.token }}</code> {{ t(v.label) }}</span>
            </div>
            <div class="tk-small mb-3" *ngIf="activePreview() as pv">{{ t('s.preview') }} <b>{{ pv }}</b></div>

            <h5 class="mt-3">{{ t('s.tb.profileNames') }}</h5>
            <div class="text-muted tk-small mb-2">{{ t('s.tb.profileNamesDesc') }}</div>
            <div class="d-flex align-items-center tk-row mb-1" *ngFor="let r of tb.profileNames; let i = index">
                <select class="form-control tk-profile" [(ngModel)]="r.profileId" (ngModelChange)="saveToolbar()" [disabled]="!tb.enabled">
                    <option *ngFor="let p of toolbarProfiles()" [ngValue]="p.id">{{ p.name }} ({{ p.type }})</option>
                </select>
                <input class="form-control tk-grow tk-mono" [(ngModel)]="r.name" (ngModelChange)="previewToolbar()" (change)="saveToolbar()" [disabled]="!tb.enabled" [placeholder]="t('s.tb.namePlaceholder')">
                <button class="btn btn-link btn-sm" (click)="removeProfileName(i)" [disabled]="!tb.enabled" [title]="t('common.delete')">✕</button>
            </div>
            <button class="btn btn-secondary btn-sm mt-1" (click)="addProfileName()" [disabled]="!tb.enabled || !toolbarProfiles().length">{{ t('s.addProfileRule') }}</button>
            <div class="tk-small text-muted mt-1" *ngIf="!toolbarProfiles().length">{{ t('s.noProfiles') }}</div>
        </div>

        <h5 class="mt-4">{{ t('s.copy.title') }}</h5>
        <div class="text-muted tk-small mb-2">{{ t('s.copy.desc') }}</div>
        <div class="d-flex align-items-center tk-row mb-2">
            <select class="form-control tk-preset" [ngModel]="copyPresetOf(tb.copyFormat)" (ngModelChange)="setCopyPreset($event)">
                <option *ngFor="let p of copyPresets" [ngValue]="p.value">{{ t(p.label) }}</option>
                <option [ngValue]="customPreset">{{ t('common.custom') }}</option>
            </select>
            <input class="form-control tk-grow tk-mono" *ngIf="copyPresetOf(tb.copyFormat) === customPreset" [(ngModel)]="tb.copyFormat" (change)="saveToolbar()" [placeholder]="copyPlaceholder()">
        </div>
        <div class="tk-small mb-3" *ngIf="activeCopyPreview() as cp">{{ t('s.preview') }} <b class="tk-mono">{{ cp }}</b></div>
        <div class="text-muted tk-small mb-2">{{ t('s.copy.perProfile') }}</div>
        <div class="d-flex align-items-center tk-row mb-1" *ngFor="let r of tb.copyProfileFormats; let i = index">
            <select class="form-control tk-profile" [(ngModel)]="r.profileId" (ngModelChange)="saveToolbar()">
                <option *ngFor="let p of toolbarProfiles()" [ngValue]="p.id">{{ p.name }} ({{ p.type }})</option>
            </select>
            <input class="form-control tk-grow tk-mono" [(ngModel)]="r.name" (change)="saveToolbar()" [placeholder]="copyPlaceholder()">
            <button class="btn btn-link btn-sm" (click)="removeCopyRule(i)" [title]="t('common.delete')">✕</button>
        </div>
        <button class="btn btn-secondary btn-sm mt-1" (click)="addCopyRule()" [disabled]="!toolbarProfiles().length">{{ t('s.addProfileRule') }}</button>

        <h5 class="mt-4">{{ t('s.info.title') }}</h5>
        <div class="d-flex align-items-center mb-2">
            <div class="me-auto">
                <div>{{ t('s.info.toggle') }}</div>
                <div class="text-muted tk-small">{{ t('s.info.desc') }}</div>
            </div>
            <toggle [(ngModel)]="info.enabled" (ngModelChange)="saveToolbar()"></toggle>
        </div>
        <div [class.tk-disabled]="!info.enabled">
            <div class="d-flex align-items-center tk-row mb-2">
                <span>{{ t('s.info.interval') }}</span>
                <input type="number" min="3" class="form-control tk-num" [(ngModel)]="info.interval" (change)="saveToolbar()" [title]="t('s.info.intervalTitle')"><span class="text-muted">{{ t('s.seconds') }}</span>
                <span class="ms-3">{{ t('s.info.timeout') }}</span>
                <input type="number" min="1" class="form-control tk-num" [(ngModel)]="info.timeout" (change)="saveToolbar()" [title]="t('s.info.timeoutTitle')"><span class="text-muted">{{ t('s.seconds') }}</span>
            </div>
            <div class="d-flex align-items-center mb-2">
                <div class="me-auto">
                    <div>{{ t('s.info.uptime') }}</div>
                    <div class="text-muted tk-small">{{ t('s.info.uptimeDesc') }}</div>
                </div>
                <toggle [(ngModel)]="info.showUptime" (ngModelChange)="saveToolbar()"></toggle>
            </div>
            <div class="text-muted tk-small mb-2">{{ t('s.info.stateDesc') }}</div>
            <div class="d-flex align-items-center tk-row mb-1 tk-info-row" *ngFor="let it of info.items; let i = index">
                <toggle [(ngModel)]="it.enabled" (ngModelChange)="saveToolbar()" [title]="t('s.info.itemEnabled')"></toggle>
                <input class="form-control tk-label-in" [(ngModel)]="it.label" (change)="saveToolbar()" [placeholder]="t('s.info.labelPlaceholder')" [title]="t('s.info.labelTitle')">
                <input class="form-control tk-grow tk-mono" [(ngModel)]="it.command" (change)="saveToolbar()" [placeholder]="t('s.info.commandPlaceholder')" [title]="t('s.info.commandTitle')">
                <select class="form-control tk-info-profile" [(ngModel)]="it.profileId" (ngModelChange)="saveToolbar()" [title]="t('s.info.profileTitle')">
                    <option [ngValue]="''">{{ t('s.info.allSsh') }}</option>
                    <option *ngFor="let p of sshProfiles()" [ngValue]="p.id">{{ p.name }}</option>
                </select>
                <button class="btn btn-link btn-sm" (click)="moveInfo(i, -1)" [disabled]="i === 0" [title]="t('s.moveUp')">▲</button>
                <button class="btn btn-link btn-sm" (click)="moveInfo(i, 1)" [disabled]="i === info.items.length - 1" [title]="t('s.moveDown')">▼</button>
                <button class="btn btn-link btn-sm" (click)="removeInfo(i)" [title]="t('common.delete')">✕</button>
            </div>
            <div class="d-flex tk-row mt-1">
                <button class="btn btn-secondary btn-sm" (click)="addInfo()">{{ t('s.info.add') }}</button>
                <button class="btn btn-secondary btn-sm" (click)="addInfoExamples()" [title]="t('s.info.examplesTitle')">{{ t('s.info.examples') }}</button>
            </div>
            <div class="text-muted tk-small mt-1">{{ t('s.info.warning') }}</div>
        </div>
    </div>
</div>
`,
    styles: [`
        .tk-row { gap: 6px; flex-wrap: wrap }
        .tk-grow { flex: 1 1 100px; width: auto; min-width: 80px }
        .tk-small { font-size: 12px }
        .tk-mono { font-family: monospace }
        .tk-slot { width: 18px; text-align: center; font-weight: bold; opacity: .7 }
        .tk-color { width: 120px }
        .tk-name { flex: 1 1 180px; min-width: 140px }
        .tk-connect { width: 170px }
        .tk-tabs { padding-left: 24px }
        .tk-preset { width: 240px }
        .tk-field { width: 120px }
        .tk-group-name { width: 120px }
        .tk-rule .btn, .tk-info-row .btn { padding-left: 4px; padding-right: 4px }
        .tk-match { min-width: 70px }
        .tk-profile { width: 260px }
        .tk-num { width: 80px }
        .tk-volume { gap: 8px }
        .tk-volume input { width: 160px }
        .tk-volume span { width: 42px; text-align: right }
        .tk-label-in { width: 100px }
        .tk-info-profile { width: 170px }
        .tk-tab-title { flex: 1 1 200px }
        .tk-tab-color { width: 150px }
        .tk-swatch { width: 10px; height: 24px; border-radius: 2px; border: 1px solid rgba(128,128,128,.4) }
        .tk-dot { width: 10px; height: 10px; border-radius: 50% }
        .tk-list { display: flex; flex-direction: column; min-width: 320px }
        .tk-disabled { opacity: .55 }
        .tk-drop { display: flex; flex-direction: column }
        .tk-drag-row { padding: 3px 4px; border-radius: 4px; background: rgba(128,128,128,.08); margin-bottom: 3px }
        .tk-off-row { padding: 3px 4px }
        .tk-handle { cursor: grab; opacity: .7; width: 14px; text-align: center; user-select: none }
        .tk-handle-off { visibility: hidden }
        .tk-order { width: 16px; font-size: 12px; opacity: .7; text-align: right }
        .cdk-drag-preview.tk-drag-row { box-shadow: 0 4px 12px rgba(0,0,0,.35); background: var(--bs-body-bg, #222) }
        .cdk-drag-placeholder { opacity: .3 }
        .cdk-drag-preview.tk-saved-card { box-shadow: 0 6px 16px rgba(0,0,0,.4) }
        .cdk-drop-list-dragging .tk-saved-card:not(.cdk-drag-placeholder) { transition: transform 150ms ease }
        .cdk-drop-list-dragging .tk-drag-row:not(.cdk-drag-placeholder) { transition: transform 150ms ease }
    `],
})
export class TabKitSettingsComponent {
    section: 'general' | 'groups' | 'notifications' | 'toolbar' = 'general'
    /** 번역 (템플릿에서 쓴다) */
    t (key: I18nKey, params?: Record<string, string | number>): string {
        return tr(key, params)
    }

    /** 선택지 설명. 선택 상자와 각 선택지에 마우스를 올리면 툴팁으로 보인다 */
    startupHelp (action: string): string {
        const keys: Record<string, I18nKey> = { restore: 's.help.restore', 'open-groups': 's.help.openGroups', ask: 's.help.ask', none: 's.help.none' }
        return keys[action] ? tr(keys[action]) : ''
    }

    connectHelp (connect: string): string {
        return tr(connect === 'immediate' ? 's.help.immediate' : 's.help.onActivate')
    }

    colorName (i: number): string {
        return tr(GROUP_COLOR_KEYS[i])
    }

    formatPlaceholder (): string {
        return tr('s.example', { text: '{name} - {host}' })
    }

    copyPlaceholder (): string {
        return tr('s.example', { text: '{user}@{host}' })
    }

    profileExample (): string {
        return JSON.stringify({ profile: tr('s.transfer.exampleProfile') }).replace(':', ': ')
    }

    savedAtText (iso: string): string {
        return tr('s.ws.savedAt', { time: formatTime(iso) })
    }

    historyDesc (): string {
        return tr('s.history.desc', { count: this.historySize })
    }

    historyText (h: SessionHistoryEntry): string {
        return tr('common.tabs', { count: h.tabCount }) + ' · ' + tr('common.groupsList', { names: h.groupNames.join(', ') || tr('s.history.noGroups') })
    }

    savedGroupStatus (g: SavedGroup): string {
        return tr('common.tabs', { count: g.tabs.length }) + (this.isOpen(g) ? ' · ' + tr('common.open') : '')
    }
    toolbarVars = TOOLBAR_VARIABLES.map(v => ({ ...v, token: '{' + v.key + '}' }))
    presets = TOOLBAR_PRESETS
    customPreset = '__custom__'
    /** 사용자 지정을 고른 뒤 아직 미리 정한 형식과 같은 값일 때도 입력칸을 보여 준다 */
    customEditing = false
    copyPresets = COPY_PRESETS
    autoFields = AUTO_GROUP_FIELDS
    copyCustomEditing = false
    colors = GROUP_COLORS
    expanded: Record<string, boolean> = {}
    history: SessionHistoryEntry[] = []
    historySize = 5

    constructor (
        public store: GroupStoreService,
        public actions: GroupActionsService,
        public transfer: GroupTransferService,
        private runtime: GroupRuntimeService,
        public app: AppService,
        private config: ConfigService,
        private sessionRestore: SessionRestoreService,
        private toolbarName: ToolbarNameService,
        private autoGroup: AutoGroupService,
        public workspaces: WorkspaceService,
        public notifier: NotifierService,
    ) {
        this.history = this.sessionRestore.listHistory()
    }

    get cfg (): TabKitConfig {
        return this.config.store.tabkit
    }

    /** Tabby 기본 "Restore terminal tabs on app start"가 켜져 있으면 TabKit 시작 동작은 쓰지 않는다 */
    get builtinRestore (): boolean {
        return !!this.config.store.recoverTabs
    }

    // ------------------------------------------------------- 작업 공간

    async overwriteWorkspace (id: string): Promise<void> {
        const w = this.workspaces.find(id)
        const choice = await this.actions.choose(tr('s.ws.overwriteConfirm', { name: w?.name ?? '' }), [
            { name: tr('common.cancel'), result: 'cancel' },
            { name: tr('common.overwrite'), description: tr('s.ws.overwriteConfirmDesc', { count: this.app.tabs.length }), result: 'ok' },
        ])
        if (choice === 'ok') {
            await this.workspaces.overwrite(id)
        }
    }

    async removeWorkspace (id: string): Promise<void> {
        const w = this.workspaces.find(id)
        const choice = await this.actions.choose(tr('s.ws.deleteConfirm', { name: w?.name ?? '' }), [
            { name: tr('common.cancel'), result: 'cancel' },
            { name: tr('common.delete'), description: tr('dialog.openTabsStay'), result: 'ok' },
        ])
        if (choice === 'ok') {
            await this.workspaces.remove(id)
        }
    }

    // ------------------------------------------------------- 자동 그룹 배정

    get ag (): AutoGroupConfig {
        return this.cfg.autoGroup
    }

    patternValid (pattern: string): boolean {
        return !pattern || !!compile(pattern)
    }

    addRule (): void {
        this.ag.rules = [...this.ag.rules, { enabled: true, field: 'host', pattern: '', group: this.store.saved[0]?.name ?? '' }]
        this.save()
    }

    removeRule (i: number): void {
        this.ag.rules = this.ag.rules.filter((_, j) => j !== i)
        this.save()
    }

    moveRule (i: number, d: number): void {
        const list = [...this.ag.rules]
        const [r] = list.splice(i, 1)
        list.splice(i + d, 0, r)
        this.ag.rules = list
        this.save()
    }

    private ruleMatches (r: AutoGroupRule): BaseTabComponent[] {
        return this.app.tabs.filter(t => this.autoGroup.matches({ ...r, enabled: true }, t))
    }

    ruleMatchText (r: AutoGroupRule): string {
        if (!this.patternValid(r.pattern)) {
            return tr('s.ag.invalid')
        }
        return r.pattern && r.group ? tr('s.ag.matchCount', { count: this.ruleMatches(r).length }) : ''
    }

    ruleMatchTitle (r: AutoGroupRule): string {
        if (!this.patternValid(r.pattern)) {
            return tr('s.ag.invalidTitle')
        }
        const names = this.ruleMatches(r).map(t => t.customTitle || t.title)
        return names.length ? tr('s.ag.matchList', { names: names.join(', ') }) : tr('s.ag.noMatch')
    }

    // ------------------------------------------------------- 툴바

    get tb (): ToolbarConfig {
        return this.cfg.toolbar
    }

    presetOf (format: string): string {
        return !this.customEditing && this.presets.some(p => p.value === format) ? format : this.customPreset
    }

    setPreset (value: string): void {
        this.customEditing = value === this.customPreset
        if (!this.customEditing) {
            this.tb.format = value
        }
        this.saveToolbar()
    }

    /** 이름을 바꿀 수 있는 프로필 (툴바에 연결 정보가 표시되는 종류) */
    toolbarProfiles (): { id: string, name: string, type: string }[] {
        return (this.config.store.profiles ?? []).filter((p: any) => p.id && ['ssh', 'telnet', 'serial'].includes(p.type))
    }

    addProfileName (): void {
        const used = new Set(this.tb.profileNames.map(r => r.profileId))
        const first = this.toolbarProfiles().find(p => !used.has(p.id)) ?? this.toolbarProfiles()[0]
        this.tb.profileNames = [...this.tb.profileNames, { profileId: first.id, name: '' }]
        this.saveToolbar()
    }

    removeProfileName (i: number): void {
        this.tb.profileNames = this.tb.profileNames.filter((_, j) => j !== i)
        this.saveToolbar()
    }

    /** 설정 탭을 열기 직전에 쓰던 터미널 탭의 툴바에 표시될 이름 */
    activePreview (): string | null {
        const tabs = this.app.tabs.filter(t => typeof (t as any).getAllTabs === 'function')
        const top = tabs.find(t => t === this.app.activeTab) ?? tabs[0]
        if (!top) {
            return null
        }
        const terminal = (top as any).getFocusedTab?.() ?? (top as any).getAllTabs()[0]
        if (!terminal?.profile || !['ssh', 'telnet', 'serial'].includes(terminal.profile.type)) {
            return null
        }
        return this.toolbarName.nameFor(terminal, top) || tr('s.originalName')
    }

    copyPresetOf (format: string): string {
        return !this.copyCustomEditing && this.copyPresets.some(p => p.value === format) ? format : this.customPreset
    }

    setCopyPreset (value: string): void {
        this.copyCustomEditing = value === this.customPreset
        if (!this.copyCustomEditing) {
            this.tb.copyFormat = value
        }
        this.saveToolbar()
    }

    addCopyRule (): void {
        const list = this.tb.copyProfileFormats ?? []
        const used = new Set(list.map(r => r.profileId))
        const first = this.toolbarProfiles().find(p => !used.has(p.id)) ?? this.toolbarProfiles()[0]
        this.tb.copyProfileFormats = [...list, { profileId: first.id, name: '' }]
        this.saveToolbar()
    }

    // ------------------------------------------------------- 서버 정보

    get info (): ServerInfoConfig {
        return this.tb.info
    }

    sshProfiles (): { id: string, name: string }[] {
        return this.toolbarProfiles().filter(p => p.type === 'ssh')
    }

    addInfo (): void {
        this.info.items = [...this.info.items, { enabled: true, label: '', command: '', profileId: '' }]
        this.saveToolbar()
    }

    addInfoExamples (): void {
        const have = new Set(this.info.items.map(i => i.command))
        this.info.items = [...this.info.items, ...serverInfoExamples().filter(e => !have.has(e.command)).map(e => ({ ...e }))]
        this.saveToolbar()
    }

    moveInfo (i: number, d: number): void {
        const list = [...this.info.items]
        const [x] = list.splice(i, 1)
        list.splice(i + d, 0, x)
        this.info.items = list
        this.saveToolbar()
    }

    removeInfo (i: number): void {
        this.info.items = this.info.items.filter((_, j) => j !== i)
        this.saveToolbar()
    }

    removeCopyRule (i: number): void {
        this.tb.copyProfileFormats = (this.tb.copyProfileFormats ?? []).filter((_, j) => j !== i)
        this.saveToolbar()
    }

    /** 지금 터미널 탭에서 우클릭 → 복사로 복사될 글자 */
    activeCopyPreview (): string | null {
        const tabs = this.app.tabs.filter(t => typeof (t as any).getAllTabs === 'function')
        const top = tabs.find(t => t === this.app.activeTab) ?? tabs[0]
        const terminal = top ? (top as any).getFocusedTab?.() ?? (top as any).getAllTabs()[0] : null
        if (!top || !terminal?.profile || !['ssh', 'telnet', 'serial'].includes(terminal.profile.type)) {
            return null
        }
        return this.toolbarName.copyTextFor(terminal, top) || null
    }

    previewToolbar (): void {
        this.toolbarName.queue()
    }

    saveToolbar (): void {
        this.config.save()
        this.toolbarName.queue()
    }

    /** 탭별 연결 방식 상자의 툴팁 */
    connectTitle (t: GroupTab): string {
        if (!this.needsConnect(t)) {
            return tr('s.connect.local')
        }
        const text = tr('s.connect.prefix', { text: this.connectHelp(t.connect) })
        return this.cfg.connectOnActivate ? text : `${text} (${tr('s.connect.globalOff')})`
    }

    trackById (_: number, g: SavedGroup): string {
        return g.id
    }

    save (): void {
        this.config.save()
    }

    // ------------------------------------------------------- 시작할 때 열 그룹

    /** 켜진 그룹 (여는 순서대로) */
    enabledStartup (): SavedGroup[] {
        return (this.cfg.startupGroups ?? []).map(id => this.store.find(id)).filter(Boolean) as SavedGroup[]
    }

    disabledStartup (): SavedGroup[] {
        const ids = this.cfg.startupGroups ?? []
        return this.store.saved.filter(g => !ids.includes(g.id))
    }

    /** 끌어서 놓은 위치로 여는 순서를 바꾼다 */
    dropStartup (event: { previousIndex: number, currentIndex: number }): void {
        const list = this.enabledStartup().map(g => g.id)
        const [moved] = list.splice(event.previousIndex, 1)
        list.splice(event.currentIndex, 0, moved)
        this.cfg.startupGroups = list
        this.save()
    }

    isStartupGroup (g: SavedGroup): boolean {
        return (this.cfg.startupGroups ?? []).includes(g.id)
    }


    toggleStartupGroup (g: SavedGroup): void {
        const list = this.enabledStartup().map(x => x.id)
        this.cfg.startupGroups = list.includes(g.id) ? list.filter(x => x !== g.id) : [...list, g.id]
        this.save()
    }

    // ------------------------------------------------------------ 세션 기록

    removeHistory (k: number): void {
        this.sessionRestore.removeHistory(k)
        this.history = this.sessionRestore.listHistory()
    }

    // ------------------------------------------------------------ 저장된 그룹

    isOpen (g: SavedGroup): boolean {
        return !!this.openGroupFor(g)
    }

    /** 이 저장된 그룹이 지금 열려 있으면 그 열린 그룹 */
    private openGroupFor (g: SavedGroup) {
        return [...this.runtime.groups.values()].find(x => x.savedGroupId === g.id && this.runtime.groupMembers(x.instanceId).length > 0)
    }

    /** 열린 그룹의 탭이 저장된 그룹과 같은 구성일 때만 탭 단위로 적용한다 (순서가 어긋나면 엉뚱한 탭이 바뀌므로) */
    private openTabFor (g: SavedGroup, j: number): any {
        const open = this.openGroupFor(g)
        if (!open) {
            return null
        }
        const members = this.runtime.groupMembers(open.instanceId)
        return members.length === g.tabs.length ? members[j] : null
    }

    patch (g: SavedGroup, patch: Partial<SavedGroup>): void {
        this.store.update(g.id, patch)
    }

    setGroupColor (g: SavedGroup, color: string): void {
        this.store.update(g.id, { color })
        const open = this.openGroupFor(g)
        if (open) {
            this.runtime.recolor(open.instanceId, color)
        }
    }

    renameGroup (g: SavedGroup, name: string): void {
        name = name.trim()
        if (!name || name === g.name) {
            return
        }
        this.store.update(g.id, { name })
        const open = this.openGroupFor(g)
        if (open) {
            this.runtime.rename(open.instanceId, name)
        }
    }

    /** 끌어서 놓은 위치로 저장된 그룹 순서(= 단축키 슬롯)를 바꾼다 */
    dropSaved (event: { previousIndex: number, currentIndex: number }): void {
        if (event.previousIndex === event.currentIndex) {
            return
        }
        const list = [...this.store.saved]
        const [item] = list.splice(event.previousIndex, 1)
        list.splice(event.currentIndex, 0, item)
        this.store.replaceAll(list)
    }

    duplicate (g: SavedGroup): void {
        const copy: SavedGroup = JSON.parse(JSON.stringify(g))
        copy.id = uid()
        copy.name = tr('s.copySuffix', { name: g.name })
        copy.createdAt = copy.updatedAt = new Date().toISOString()
        delete copy.lastUsedAt
        const list = [...this.store.saved]
        list.splice(list.indexOf(g) + 1, 0, copy)
        this.store.replaceAll(list)
    }

    async remove (g: SavedGroup): Promise<void> {
        await this.actions.confirmRemove(g)
    }

    tabTitle (t: GroupTab): string {
        return t.token.tabCustomTitle || ''
    }

    describe (t: GroupTab): string {
        const kinds = new Set<string>()
        const walk = (tok: any) => {
            if (tok?.profile) {
                kinds.add(`${tok.type.replace(/^app:|-tab$/g, '')}: ${tok.profile.name ?? ''}`)
            }
            ;(tok?.children ?? []).forEach(walk)
        }
        walk(t.token)
        const list = [...kinds]
        return list.length > 1 ? tr('s.split', { count: list.length, list: list.join(', ') }) : list[0] ?? t.token.type
    }

    needsConnect (t: GroupTab): boolean {
        return needsStandby(t.token)
    }

    private editTabs (g: SavedGroup, fn: (tabs: GroupTab[]) => GroupTab[]): void {
        const tabs = fn(JSON.parse(JSON.stringify(g.tabs)))
        const activeIndex = Math.min(g.activeIndex, Math.max(0, tabs.length - 1))
        this.store.update(g.id, { tabs, activeIndex })
    }

    /** 탭 색 (Tabby 탭 색과 같은 값. 그룹 색과는 따로 표시된다). 열려 있으면 그 탭에도 적용 */
    recolorTab (g: SavedGroup, j: number, color: string): void {
        const live = this.openTabFor(g, j)
        this.editTabs(g, tabs => {
            if (color) {
                tabs[j].token.tabColor = color
            } else {
                delete tabs[j].token.tabColor
            }
            return tabs
        })
        if (live) {
            live.color = color || null
            this.app.emitTabsChanged()
        }
    }

    /** 탭 이름. 비우면 Tabby 자동 제목. 열려 있으면 그 탭에도 적용 */
    renameTab (g: SavedGroup, j: number, title: string): void {
        title = title.trim()
        const live = this.openTabFor(g, j)
        this.editTabs(g, tabs => {
            tabs[j].token.tabCustomTitle = title
            return tabs
        })
        if (live) {
            live.customTitle = title
            this.app.emitTabsChanged()
        }
    }

    patchTab (g: SavedGroup, j: number, patch: Partial<GroupTab>): void {
        this.editTabs(g, tabs => {
            tabs[j] = { ...tabs[j], ...patch }
            return tabs
        })
    }

    moveTab (g: SavedGroup, j: number, delta: number): void {
        this.editTabs(g, tabs => {
            const [item] = tabs.splice(j, 1)
            tabs.splice(j + delta, 0, item)
            return tabs
        })
    }

    removeTab (g: SavedGroup, j: number): void {
        this.editTabs(g, tabs => tabs.filter((_, k) => k !== j))
    }
}
