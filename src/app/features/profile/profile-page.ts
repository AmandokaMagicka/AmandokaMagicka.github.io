import { Component, ElementRef, HostListener, inject, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LocalProfileService } from '../../core/profile/local-profile.service';
import { LocalAccountService } from '../../core/profile/local-account.service';
import { VisualPreferencesService } from '../../core/profile/visual-preferences.service';
import { LocalProfile, PROFILE_AVATARS, ProfileAvatar, ProfileImageSelection, ProfileValidationErrors, validateProfile } from '../../core/profile/local-profile';
import { MAJOR_ARCANA_AVATARS, PROFILE_AVATAR_GROUPS, findProfileAvatar } from '../../core/profile/profile-avatars';
import { ProfileImageService } from '../../core/profile/profile-image.service';
import { createReservedNicknameMessagePicker } from '../../core/profile/reserved-nickname-messages';
import { normalizeNickname, validateNickname } from '../../core/profile/reserved-nickname';
import { ALL_ACHIEVEMENTS, AchievementRarity, AchievementService } from '../../core/profile/achievement.service';
import { LegacyAudioService } from '../../core/profile/legacy-audio.service';
import { TimeTrackingService } from '../../core/profile/time-tracking.service';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { filter, Subscription } from 'rxjs';
import { TarotCardComponent } from '../../shared/components/tarot-card/tarot-card';
import { AchievementMedallionComponent } from '../../shared/components/achievement-medallion/achievement-medallion';
import { ArcanoIconComponent, ArcanoIconName } from '../../shared/components/arcano-icon/arcano-icon';
import { ExperienceModeSelectorComponent } from '../../shared/components/experience-mode-selector/experience-mode-selector';
import { ContextualGuidanceComponent } from '../../shared/components/contextual-guidance/contextual-guidance';

type SymbolOption = { id: ProfileAvatar; name: string; symbol: string };
type ProfilePhotoTarget = 'avatar' | 'cover';

@Component({
  selector: 'app-profile-page',
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink, TarotCardComponent, AchievementMedallionComponent, ArcanoIconComponent, ExperienceModeSelectorComponent, ContextualGuidanceComponent],
  template: `
    <section class="profile-page" [class.mobile-preview-active]="mobilePreview">
      @if (profilePersistenceError) { <p class="profile-persistence-error" role="alert">{{ profilePersistenceError }}</p> }

      @if (mode === 'login') {
        <section class="editor"><p class="eyebrow">ACESSO LOCAL</p><h2>Entrar</h2><p>Retome o perfil salvo neste navegador. Nenhuma senha é solicitada.</p>
          @if (storedProfile) { <p>{{ storedProfile.username }}</p><div class="actions"><button class="primary-button" type="button" (click)="resumeProfile()">Retomar perfil</button><button type="button" (click)="cancelFlow()">Voltar ao painel</button></div> }
          @else { <p>Nenhum perfil salvo neste navegador.</p><div class="actions"><button class="primary-button" type="button" (click)="startCreation()">Criar perfil</button><button type="button" (click)="cancelFlow()">Voltar ao painel</button></div> }
        </section>
      }
      @if (mode === 'create' && storedProfile?.zodiacId) {
        <section class="editor"><p>Já existe um perfil salvo neste navegador. Entre para retomá-lo e preserve os dados existentes.</p><button class="primary-button" type="button" (click)="startLogin()">Entrar</button><button type="button" (click)="cancelFlow()">Voltar ao painel</button></section>
      }
      @if (!profile && mode === 'view' && accounts.signedIn && activeTab !== 'settings') {
        <section class="profile-empty-state" aria-labelledby="profile-empty-title">
          <p class="eyebrow">PERSONALIZAÇÃO OPCIONAL</p>
          <h1 id="profile-empty-title">Seu perfil pode esperar</h1>
          <p>Você já pode criar um personagem e começar a aventura sem escolher signo, arcano, foto ou capa. A conta local já permite acessar as ferramentas e guardar seu progresso neste navegador.</p>
          <app-contextual-guidance topicId="profile.optional" title="O que o perfil muda?" summary="A personalização da conta é separada da ficha de jogo." body="Signo, arcano, foto e capa ajudam a personalizar seu perfil; não mudam atributos, regras ou acesso à aventura. Você pode preencher isso depois em Meu perfil." />
          <div class="profile-empty-actions">
            <a class="primary-button" routerLink="/personagens/criar">Criar personagem</a>
            <button type="button" class="secondary-button" (click)="startCreation()">Personalizar perfil</button>
            <a class="profile-empty-settings" routerLink="/perfil" [queryParams]="{tab:'settings'}">Abrir configurações da conta</a>
          </div>
        </section>
      }
      @if (profile && mode === 'view') {
        <div class="profile-tabs" role="group" aria-label="Seções do perfil">
          @for (tab of tabs; track tab.id) { <button type="button" [attr.aria-pressed]="activeTab === tab.id" [class.active]="activeTab === tab.id" (click)="activeTab = tab.id"><span class="tab-icon"><app-arcano-icon [name]="tab.icon" /></span><span class="tab-label">{{ tab.label }}</span></button> }
        </div>
        @if (activeTab === 'overview') {
        <section class="profile-card" aria-label="Perfil atual">
          <div class="profile-cover-area">
            @if (coverPreviewUrl) { <img class="cover-photo" [src]="coverPreviewUrl" [style.object-position]="profile.coverPosition || '50% 50%'" alt="Imagem de capa do perfil" /> } @else { <div class="cover-placeholder" aria-label="Capa temática padrão"></div> }
            <button class="photo-camera cover-camera" type="button" aria-label="Editar foto de capa" [attr.aria-expanded]="photoMenu === 'cover'" (click)="togglePhotoMenu('cover')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h3l1.5-2h7L17 7h3v12H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"/></svg></button>
            @if (photoMenu === 'cover') { <div class="photo-menu cover-photo-menu"><button type="button" (click)="openPhotoPicker('cover')">{{ profile.coverImageRef ? 'Substituir capa' : 'Adicionar capa' }}</button>@if (profile.coverImageRef) { <button type="button" (click)="beginPhotoReposition('cover')">Reposicionar / enquadrar</button><button type="button" (click)="removeProfilePhoto('cover')">Remover capa</button> }</div> }
            <input id="cover-photo-picker" class="photo-file-input" type="file" accept="image/png,image/jpeg,image/webp" aria-label="Selecionar nova foto de capa" (change)="onHeaderPhotoSelected($event, 'cover')" />
          </div>
          <div class="profile-information">
            <div class="profile-avatar-control">
              @if (imageSource === 'custom' && imagePreviewUrl) { <img class="avatar avatar-large custom-avatar" [src]="imagePreviewUrl" [style.object-position]="profile.avatarPosition || '50% 50%'" alt="Foto de perfil" /> } @else { <span class="avatar avatar-large" data-avatar="neutral" aria-hidden="true">◉</span> }
              <button class="photo-camera avatar-camera" type="button" aria-label="Editar foto de perfil" [attr.aria-expanded]="photoMenu === 'avatar'" (click)="togglePhotoMenu('avatar')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h3l1.5-2h7L17 7h3v12H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"/></svg></button>
              @if (photoMenu === 'avatar') { <div class="photo-menu avatar-photo-menu"><button type="button" (click)="openPhotoPicker('avatar')">{{ profile.avatarSource === 'custom' ? 'Substituir foto' : 'Adicionar foto' }}</button>@if (profile.avatarSource === 'custom') { <button type="button" (click)="beginPhotoReposition('avatar')">Reposicionar / enquadrar</button><button type="button" (click)="removeProfilePhoto('avatar')">Restaurar retrato neutro</button> }</div> }
              <input id="avatar-photo-picker" class="photo-file-input" type="file" accept="image/png,image/jpeg,image/webp" aria-label="Selecionar nova foto de perfil" (change)="onHeaderPhotoSelected($event, 'avatar')" />
            </div>
            <div class="profile-summary"><p class="eyebrow">{{ profile.creatorIdentity === 'creator' ? 'CRIADORA' : 'AVENTUREIRO LOCAL' }}</p><h2>{{ profile.username }}</h2><p>{{ currentDescription }}</p><small>Criado em {{ profile.createdAt | date:'dd/MM/yyyy' }}</small></div>
            <div class="profile-actions">
              <button type="button" class="preview-profile-button" [attr.aria-pressed]="mobilePreview" [attr.aria-label]="mobilePreview ? 'Voltar a editar' : 'Modo visitante'" (click)="toggleMobilePreview()"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.2-6 9.5-6 9.5 6 9.5 6-3.2 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/></svg><span class="action-label">Modo visitante</span></button>
              <button type="button" class="edit-profile-button" aria-label="Editar perfil" [disabled]="!canEditProfile" (click)="editProfile()"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg><span class="action-label">Editar perfil</span></button>
              <div class="profile-more-actions"><button type="button" class="more-profile-button" aria-label="Mais opções do perfil" [attr.aria-expanded]="headerMoreMenu" (click)="headerMoreMenu = !headerMoreMenu"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg></button>@if (headerMoreMenu) { <div class="header-more-menu"><button type="button" (click)="openMoreAction('avatar')">Editar foto de perfil</button><button type="button" (click)="openMoreAction('cover')">Editar foto de capa</button><button type="button" (click)="openMoreAction('settings')">Configurações do perfil</button></div> }</div>
            </div>
          </div>
        </section>
        @if (photoEditorError && !photoEditorTarget) { <p class="photo-action-error" role="alert">{{ photoEditorError }}</p> }
        @if (profileEditOpen && profile && canEditProfile) {
          <div class="profile-edit-backdrop" (click)="closeProfileEditor()">
            <section class="profile-edit-dialog" role="dialog" aria-modal="true" aria-labelledby="profile-edit-title" (click)="$event.stopPropagation()" (keydown)="trapProfileEditorFocus($event)">
              <button #profileEditClose class="profile-edit-close" type="button" aria-label="Fechar edição do perfil" (click)="closeProfileEditor()">×</button>
              <p class="eyebrow">PERSONALIZAÇÃO</p><h2 id="profile-edit-title">Editar perfil</h2>
              @if (profileEditError) { <p class="profile-edit-error" role="alert">{{ profileEditError }}</p> }
              <div class="profile-edit-sections">
                <section class="profile-edit-section profile-edit-photo-section"><div class="profile-edit-value"><p class="eyebrow">FOTO DE PERFIL</p>@if (imagePreviewUrl) { <img class="profile-edit-thumbnail avatar-thumbnail" [src]="imagePreviewUrl" alt="Foto de perfil atual" /> }<strong>{{ profile.avatarSource === 'custom' ? 'Foto personalizada' : avatarLabel(profile.avatar) }}</strong></div><div class="profile-edit-controls"><button type="button" class="profile-edit-icon-button" aria-label="Editar foto de perfil" (click)="editModalPhoto('avatar')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h3l1.5-2h7L17 7h3v12H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"/></svg></button>@if (profile.avatarSource === 'custom') { <button type="button" class="profile-edit-text-button" (click)="beginPhotoReposition('avatar')">Reposicionar</button><button type="button" class="profile-edit-text-button" (click)="removeProfilePhoto('avatar')">Restaurar retrato neutro</button> }</div></section>
                <section class="profile-edit-section profile-edit-photo-section"><div class="profile-edit-value"><p class="eyebrow">FOTO DE CAPA</p>@if (coverPreviewUrl) { <img class="profile-edit-thumbnail cover-thumbnail" [src]="coverPreviewUrl" alt="Foto de capa atual" /> }<strong>{{ profile.coverImageRef ? 'Capa personalizada' : 'Capa padrão' }}</strong></div><div class="profile-edit-controls"><button type="button" class="profile-edit-icon-button" aria-label="Editar foto de capa" (click)="editModalPhoto('cover')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h3l1.5-2h7L17 7h3v12H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"/></svg></button>@if (profile.coverImageRef) { <button type="button" class="profile-edit-text-button" (click)="beginPhotoReposition('cover')">Reposicionar</button><button type="button" class="profile-edit-text-button" (click)="removeProfilePhoto('cover')">Remover capa</button> }</div></section>
                <section class="profile-edit-section"><div><p class="eyebrow">NICKNAME</p>@if (profileEditSection === 'nickname') { <label class="profile-edit-field"><span class="visually-hidden">Nickname</span><input name="profileEditNickname" [(ngModel)]="profileEditNickname" maxlength="24" autocomplete="nickname" /></label> } @else { <strong>{{ profile.username }}</strong> }</div>@if (profileEditSection === 'nickname') { <div class="profile-edit-controls"><button type="button" class="profile-edit-confirm" (click)="saveProfileEditSection()">Salvar</button><button type="button" class="profile-edit-text-button" (click)="cancelProfileEditSection()">Cancelar</button></div> } @else { <button type="button" class="profile-edit-icon-button" aria-label="Editar nickname" (click)="beginProfileEditSection('nickname')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg></button> }</section>
                <section class="profile-edit-section"><div><p class="eyebrow">DESCRIÇÃO PESSOAL</p>@if (profileEditSection === 'description') { <label class="profile-edit-field"><span class="visually-hidden">Descrição pessoal</span><textarea name="profileEditDescription" [(ngModel)]="profileEditDescription" maxlength="280" rows="3"></textarea><small>{{ profileEditDescription.length }}/280</small></label> } @else { <strong>{{ currentDescription }}</strong> }</div>@if (profileEditSection === 'description') { <div class="profile-edit-controls"><button type="button" class="profile-edit-confirm" (click)="saveProfileEditSection()">Salvar</button><button type="button" class="profile-edit-text-button" (click)="cancelProfileEditSection()">Cancelar</button></div> } @else { <button type="button" class="profile-edit-icon-button" aria-label="Editar descrição pessoal" (click)="beginProfileEditSection('description')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg></button> }</section>
                <section class="profile-edit-section"><div><p class="eyebrow">SIGNO</p><strong>{{ symbolName(profile.zodiacId) || 'Não definido' }}</strong></div><button type="button" class="profile-edit-icon-button" aria-label="Editar signo" (click)="openSymbol('zodiac')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg></button></section>
                <section class="profile-edit-section"><div><p class="eyebrow">ARCANO</p><strong>{{ symbolName(profile.arcanaId) || 'Ainda não escolhido' }}</strong></div><div class="profile-edit-controls"><button type="button" class="profile-edit-icon-button" aria-label="Editar arcano" (click)="openSymbol('arcana')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg></button>@if (profile.arcanaId) { <button type="button" class="profile-edit-text-button" (click)="removeSymbolFromProfile()">Remover arcano</button> }</div></section>
              </div>
            </section>
          </div>
        }
        @if (photoEditorTarget && photoEditorUrl) { <div class="photo-editor-backdrop" (click)="closePhotoEditor()"><section class="photo-editor-dialog" role="dialog" aria-modal="true" aria-labelledby="photo-editor-title" (click)="$event.stopPropagation()" (keydown)="trapProfileEditorFocus($event)"><button #photoEditorClose class="photo-editor-close" type="button" aria-label="Fechar editor de foto" (click)="closePhotoEditor()">×</button><p class="eyebrow">ENQUADRAMENTO</p><h2 id="photo-editor-title">{{ photoEditorTarget === 'cover' ? 'Ajustar foto de capa' : 'Ajustar foto de perfil' }}</h2><div class="photo-crop-preview" [class.round-preview]="photoEditorTarget === 'avatar'"><img [src]="photoEditorUrl" [style.object-position]="photoPositionX + '% ' + photoPositionY + '%'" alt="Prévia do enquadramento" /></div><label>Horizontal <input type="range" min="0" max="100" [(ngModel)]="photoPositionX" /></label><label>Vertical <input type="range" min="0" max="100" [(ngModel)]="photoPositionY" /></label>@if (photoEditorError) { <p class="error" role="alert">{{ photoEditorError }}</p> }<div class="actions"><button type="button" class="secondary-button" (click)="closePhotoEditor()">Cancelar</button><button type="button" class="primary-button" (click)="savePhotoEditor()">Salvar enquadramento</button></div></section></div> }
<section class="top-statistics" aria-label="Resumo de atividade"><p class="eyebrow">JORNADA</p><div class="top-statistics-grid"><div><small>Na plataforma</small><strong>{{ formatDuration(usage.stats().platformMs) }}</strong></div><div><small>Em campanhas</small><strong>{{ formatDuration(usage.stats().campaignPlayedMs) }}</strong></div><div><small>Campanhas iniciadas</small><strong>{{ usage.stats().campaignsStarted }}</strong></div><div><small>Conclu&#237;das</small><strong>{{ usage.stats().campaignsCompleted }}</strong></div><div><small>Personagens</small><strong>{{ usage.stats().charactersCreated }}</strong></div><div><small>Conquistas</small><strong>{{ usage.stats().achievementsUnlocked }}</strong></div></div></section>
        <section class="legacy-panel mystical-profile" aria-labelledby="mystical-profile-title"><p class="eyebrow">IDENTIDADE MÍSTICA</p><h2 id="mystical-profile-title">Símbolos da jornada</h2><p class="subtle">Uma leitura simbólica dos temas e da energia que acompanham este aventureiro.</p>
          @if (!profile.zodiacId) { <p class="subtle" role="status">Identidade simbólica não finalizada. Você pode completá-la depois; isso não bloqueia personagens nem aventuras.</p> }
          <div class="mystical-grid">
            @if (profile.zodiacId) { @let zodiac = symbolDetails(profile.zodiacId); <article class="mystical-symbol zodiac-symbol"><button class="symbol-edit" type="button" aria-label="Editar signo" (click)="openSymbol('zodiac')">&#9998;</button><img [src]="zodiacIcon(profile.zodiacId)" alt="" /><div><p class="eyebrow">SIGNO · ELEMENTO {{ zodiac.archetype }}</p><h3>{{ symbolName(profile.zodiacId) }}</h3><p class="symbol-keywords">{{ zodiac.keywords }}</p><p>{{ zodiac.description }}</p></div></article> }
            @if (profile.arcanaId) { @let arcana = symbolDetails(profile.arcanaId); @if (sampleArt(profile.arcanaId); as art) { <article class="mystical-symbol arcana-symbol"><button class="symbol-edit" type="button" aria-label="Editar arcano" (click)="openSymbol('arcana')">&#9998;</button><img class="profile-arcana-card" [src]="arcanaIcon(profile.arcanaId)" alt="" /><div><p class="eyebrow">ARCANO {{ arcanaNumber(profile.arcanaId) }} · {{ arcana.archetype }}</p><h3>{{ symbolName(profile.arcanaId) }}</h3><p class="symbol-keywords">{{ arcana.keywords }}</p><p>{{ arcana.description }}</p></div></article> } }
            @else { <article class="mystical-symbol arcana-unselected"><button class="symbol-edit" type="button" aria-label="Editar arcano" (click)="openSymbol('arcana')">&#9998;</button><div><p class="eyebrow">ARCANO MAIOR</p><h3>Ainda não escolhido</h3><p>Esta escolha opcional pode completar a leitura simbólica.</p></div></article> }
          </div>

        </section>
        @if (featuredAchievements.length) { <section class="legacy-panel"><h2>Conquistas desbloqueadas</h2><div class="achievement-grid">@for (achievement of featuredAchievements; track achievement.id) { <article class="achievement-card" [attr.data-rarity]="achievement.rarity"><app-achievement-medallion [achievementId]="achievement.id" [name]="achievement.name" [rarity]="achievement.rarity" /><div><strong>{{ achievement.name }}</strong><p>{{ achievement.description }}</p><small>{{ rarityLabel(achievement.rarity) }}</small></div></article> }</div></section> }
        <section class="legacy-panel" aria-labelledby="profile-statistics-title"><p class="eyebrow">LEGADO DO AVENTUREIRO</p><h2 id="profile-statistics-title">Detalhes da atividade</h2><div class="statistics-grid"><div><small>Sessão visível atual</small><strong>{{ formatDuration(usage.stats().currentSessionMs) }}</strong></div><div><small>Último acesso</small><strong>{{ usage.stats().lastAccessAt | date:'dd/MM/yyyy HH:mm' }}</strong></div><div><small>Atividade atual</small><strong>{{ usage.stats().isIdle ? 'Inativo' : 'Ativo' }}</strong></div></div>@if (usage.stats().campaignPlayedMs === 0) { <p class="subtle">Este painel ainda não separa o tempo por campanha.</p> }</section>        }
        @if (activeTab === 'achievements') { <section class="legacy-panel"><div class="achievement-grid">@for (achievement of orderedAchievements; track achievement.id; let i = $index) { @if (i > 0 && !achievementUnlock(achievement.id) && achievementUnlock(orderedAchievements[i - 1].id)) { <div class="achievement-divider">Conquistas bloqueadas</div> } <article class="achievement-card" [attr.data-rarity]="achievement.rarity"><app-achievement-medallion [achievementId]="achievement.id" [name]="achievement.name" [rarity]="achievement.rarity" [locked]="!achievementUnlock(achievement.id)" /><div><strong>{{ achievement.name }}</strong><p>{{ achievement.description }}</p>@if (achievementUnlock(achievement.id); as unlocked) { <small>{{ rarityLabel(achievement.rarity) }} &middot; Desbloqueada em {{ unlocked.unlockedAt | date:'dd/MM/yyyy HH:mm' }}</small> } @else { <small>{{ rarityLabel(achievement.rarity) }} &middot; Bloqueada</small> }</div></article> }</div></section> }
        @if (activeTab === 'collection') { <section class="legacy-panel"><div class="achievement-collection-grid">@for (achievement of achievements; track achievement.id) { <article class="achievement-collection-card" [attr.data-rarity]="achievement.rarity"><app-achievement-medallion [achievementId]="achievement.id" [name]="achievement.name" [rarity]="achievement.rarity" [locked]="!achievementUnlock(achievement.id)" [large]="true" /><strong>{{ achievement.name }}</strong><small>{{ achievementUnlock(achievement.id) ? 'Desbloqueada' : 'Bloqueada' }}</small></article> }</div></section> }
        @if (activeTab === 'history') { <section class="legacy-panel"><p class="eyebrow">LEGADO DO AVENTUREIRO</p><h2>Histórico de aventuras</h2><p class="subtle">A aventura oficial O Eco Sem Nome pode ser iniciada e retomada pela biblioteca de personagens. O progresso fica salvo neste navegador. Esta seção ainda não exibe o resumo das campanhas.</p><a class="primary-button" routerLink="/personagens">Ver personagens e aventuras</a></section> }
        @if (activeTab === 'settings') {
          <section class="legacy-panel">
            <p class="eyebrow">PREFERÊNCIAS DA CONTA</p><h1>Configurações</h1>
            @if (accounts.signedIn) {
              <app-experience-mode-selector />
              <div class="account-security">
                <h3>Alterar senha</h3>
                <label for="current-password">Senha atual</label><input id="current-password" type="password" autocomplete="current-password" [(ngModel)]="accountCurrentPassword" />
                <label for="new-password">Nova senha</label><input id="new-password" type="password" autocomplete="new-password" minlength="10" maxlength="128" [(ngModel)]="accountNewPassword" />
                <label for="confirm-new-password">Confirmar nova senha</label><input id="confirm-new-password" type="password" autocomplete="new-password" minlength="10" maxlength="128" [(ngModel)]="accountConfirmPassword" />
                @if (accountMessage) { <p role="status">{{ accountMessage }}</p> }
                <button class="secondary-button" type="button" (click)="changeAccountPassword()">Salvar nova senha</button>
              </div>
              <div class="account-security danger-zone"><h3>Excluir conta</h3><p>Remove o acesso local e o perfil salvo neste navegador.</p><button class="delete-button" type="button" (click)="deleteAccount()">Excluir conta</button></div>
            }
          </section>
        }

      }

      @if (!profile && mode === 'view' && accounts.signedIn && activeTab === 'settings') {
        <section class="legacy-panel account-preferences-without-profile" aria-labelledby="account-preferences-title">
          <p class="eyebrow">PREFERÊNCIAS DA CONTA</p><h1 id="account-preferences-title">Configurações</h1>
          <app-experience-mode-selector />
        </section>
      }

      @if ((mode === 'create' && !storedProfile) || (mode === 'edit' && profile)) {
      <section class="editor" aria-labelledby="editor-title">
        <p class="eyebrow">{{ profile ? 'PERSONALIZAÇÃO' : 'PRIMEIROS PASSOS' }}</p>
        <h2 id="editor-title">{{ profile ? 'Editar perfil' : 'Criar perfil' }}</h2>
        @if (!profile && accounts.activeNickname) { <p class="subtle">Conta: <strong>{{ accounts.activeNickname }}</strong></p> }
        @if (mode === 'create') {
          <app-contextual-guidance topicId="profile.optional-setup" title="Esta personalização é opcional" summary="Você pode sair agora e criar um personagem; seus dados de conta ficam preservados." body="Para salvar um perfil simbólico completo, escolha um signo. Foto, capa e arcano são opcionais. Nenhuma destas escolhas altera seu personagem ou as regras do jogo." />
          <button type="button" class="profile-skip-button" (click)="leaveProfileSetup()">Pular personalização e ir ao painel</button>
        }
        <nav class="creation-progress" aria-label="Etapas do perfil">
          @for (step of visibleCreationSteps; track step.id; let index = $index) { <button type="button" [class.current]="creationStep === step.id" [attr.aria-current]="creationStep === step.id ? 'step' : null" (click)="goToStep(step.id)"><span aria-hidden="true">{{ index + 1 }}</span><span class="visually-hidden">Etapa {{ index + 1 }} de {{ visibleCreationSteps.length }}: </span>{{ step.label }}</button> }
        </nav>
        <form (ngSubmit)="save()" #profileForm="ngForm" novalidate>
          @if (creationStep === 1 && mode === 'edit') {
          @if (accounts.signedIn) { <p>Nickname da conta: <strong>{{ accounts.activeNickname }}</strong></p> }
          @else {
          <label for="username">Nome de usuário</label>
          <input id="username" name="username" [(ngModel)]="username" (ngModelChange)="clearErrors()" required minlength="2" maxlength="24" autocomplete="nickname" aria-describedby="username-hint username-error reserved-explanation" />
          <small id="username-hint" class="hint">De 2 a 24 caracteres. Nicknames que imitem a Criadora são reservados.</small>
          @if (errors.username) { <small id="username-error" class="error" role="alert">{{ reservedMessage || errors.username }}</small> }
          @if (reservedExplanation) { <small id="reserved-explanation" class="reserved-explanation" role="status">{{ reservedExplanation }}</small> }
          }
          <div class="step-actions"><button type="button" class="primary-button" (click)="nextStep()">Continuar para a foto</button></div>
          }

          @if (creationStep === 2) {
          <p class="step-intro">A foto é independente da identidade mística. Envie uma imagem ou mantenha o retrato neutro.</p>
          <fieldset class="image-source-fieldset">
            <legend>Imagem de perfil</legend>
            <div class="image-source-options">
              <label><input type="radio" name="imageSource" value="preset" [(ngModel)]="imageSource" (ngModelChange)="clearErrors()" /> Retrato neutro</label>
              <label><input type="radio" name="imageSource" value="custom" [(ngModel)]="imageSource" (ngModelChange)="clearErrors()" /> Foto personalizada</label>
            </div>
            @if (imageSource === 'custom') {
              <label class="upload-label" for="profile-image">Enviar foto</label>
              <input id="profile-image" class="file-input" type="file" accept="image/png,image/jpeg,image/webp" (change)="selectImage($event)" aria-describedby="image-hint image-error" />
              <small id="image-hint" class="hint">PNG, JPEG ou WebP, até 5 MB. A imagem fica neste navegador.</small>
              @if (imagePreviewUrl) {
                <div class="image-preview">
                  <img [src]="imagePreviewUrl" alt="Pré-visualização da foto de perfil" />
                  <button type="button" class="remove-image-button" (click)="removeCustomImage()">Remover foto personalizada</button>
                </div>
              }
              @if (errors.customImage) { <small id="image-error" class="error" role="alert">{{ errors.customImage }}</small> }
              @if (imageError) { <small class="error" role="alert">{{ imageError }}</small> }
            }
          </fieldset>

            <fieldset class="image-source-fieldset">
              <legend>Imagem de capa</legend>
              <label class="upload-label" for="cover-image">{{ coverPreviewUrl ? 'Substituir capa' : 'Enviar capa' }}</label>
              <input id="cover-image" class="file-input" type="file" accept="image/png,image/jpeg,image/webp" (change)="selectCover($event)" aria-describedby="cover-hint" />
              <small id="cover-hint" class="hint">PNG, JPEG ou WebP, até 5 MB. A capa fica neste navegador.</small>
              @if (coverPreviewUrl) { <div class="image-preview"><img class="cover-preview" [src]="coverPreviewUrl" alt="Pré-visualização da capa" /><button type="button" class="remove-image-button" (click)="removeCover()">Remover capa</button></div> }
              @if (coverError) { <small class="error" role="alert">{{ coverError }}</small> }
            </fieldset>

          <div class="actions"><button type="button" class="secondary-button" (click)="mode === 'create' ? leaveProfileSetup() : previousStep()">{{ mode === 'create' ? 'Ir ao painel' : 'Voltar' }}</button><button type="button" class="primary-button" (click)="nextStep()">Continuar para a identidade</button></div>
          }

          @if (creationStep === 3) {
          <section class="mystic-identity" aria-labelledby="mystic-identity-title">
            <p class="eyebrow">IDENTIDADE MÍSTICA</p><h3 id="mystic-identity-title">Símbolos que acompanham sua jornada</h3>
            <p class="subtle">A escolha é pessoal e não precisa corresponder à sua data de nascimento.</p>
            <button type="button" class="identity-choice" (click)="openSymbol('zodiac')"><span>Zodíaco clássico · necessário para salvar o perfil completo</span><strong class="identity-choice-value">@if (chosenZodiacId) { <img class="zodiac-choice-emblem" [src]="zodiacIcon(chosenZodiacId)" alt="" /> }{{ symbolName(chosenZodiacId) || 'Escolha um signo' }}</strong></button>
            <p class="hint">Escolha um signo para concluir a identidade mística. Isso não é necessário para criar personagem ou jogar.</p>
            <button type="button" class="identity-choice" (click)="openSymbol('arcana')"><span>Arcano maior — Opcional</span><strong>{{ symbolName(chosenArcanaId) || 'Escolha uma carta' }}</strong></button>
            <p class="hint">Escolha uma carta de tarô que represente sua personalidade ou jornada.</p>
            @if (errors.zodiac) { <small class="error" role="alert">{{ errors.zodiac }}</small> }
            @else if (!chosenZodiacId) { <p class="hint" role="status">Para salvar um perfil simbólico completo, escolha um signo. Você pode pular esta personalização sem afetar personagens ou aventuras.</p> }
          </section>
          <div class="actions"><button type="button" class="secondary-button" (click)="previousStep()">Voltar</button><button type="button" class="primary-button" [disabled]="!chosenZodiacId" (click)="nextStep()">Continuar para concluir</button></div>
          }

          @if (creationStep === 4) {
          <section class="profile-finish-preview" aria-label="Prévia do perfil">
            <p class="eyebrow">PRÉVIA DO PERFIL</p>
            @if (coverPreviewUrl) { <img class="cover-preview" [src]="coverPreviewUrl" alt="Prévia da imagem de capa" /> }
            @if (imageSource === 'custom' && imagePreviewUrl) { <img class="avatar avatar-large custom-avatar" [src]="imagePreviewUrl" alt="Prévia da foto de perfil" /> }
            @else { <span class="avatar avatar-large" aria-hidden="true">◉</span> }
            <h3>{{ accounts.activeNickname || username }}</h3>
            @if (chosenZodiacId) { <div class="finish-identity">
              <div class="identity-badge"><img class="zodiac-emblem" [src]="zodiacIcon(chosenZodiacId)" alt="" /><strong>{{ symbolName(chosenZodiacId) }}</strong></div>
              @if (chosenArcanaId && sampleArt(chosenArcanaId); as art) { <div class="identity-badge"><app-tarot-card class="finish-arcana-card" [art]="art" [compact]="true" /><strong>{{ symbolName(chosenArcanaId) }}</strong></div> }
            </div> }
          </section>

          <div class="actions">
            <button type="button" class="secondary-button" (click)="previousStep()">Voltar</button>
            <button class="primary-button" type="submit" [disabled]="!chosenZodiacId">{{ profile ? 'Salvar alterações' : 'Finalizar perfil' }}</button>
            @if (profile) { <button class="delete-button" type="button" (click)="deleteProfile()">Excluir perfil</button> }
          </div>
          }
        </form>
      </section>
      }
      @if (symbolModal) {
        <div class="modal-backdrop" (click)="closeSymbol()" (keydown.escape)="closeSymbol()">
          <section class="symbol-modal" role="dialog" aria-modal="true" aria-labelledby="symbol-title" (click)="$event.stopPropagation()" (keydown)="trapProfileEditorFocus($event)">
            <button #symbolClose class="modal-close" type="button" aria-label="Fechar seleção de símbolo" (click)="closeSymbol()">×</button>
            @if (profileEditError) { <p class="profile-edit-error" role="alert">{{ profileEditError }}</p> }
            <div class="symbol-detail">
              <div class="symbol-detail-copy">
                <p class="eyebrow">{{ symbolModal.kind === 'zodiac' ? 'ZODÍACO' : 'ARCANOS MAIORES' }}</p>
                <h2 id="symbol-title">{{ symbolModal.item?.name || 'Escolha seu símbolo' }}</h2>
                <p class="subtle">{{ symbolModal.item ? symbolDescription(symbolModal.item.id) : 'Escolha uma opção disponível.' }}</p>
                @if (symbolModal.item; as item) {
                  @let details = symbolDetails(item.id);
                  <div class="symbol-facts">
                    <p><strong>{{ symbolModal.kind === 'zodiac' ? 'Elemento' : 'Arquétipo' }}:</strong> {{ details.archetype }}</p>
                    <p><strong>{{ symbolModal.kind === 'zodiac' ? 'Período' : 'Significado' }}:</strong> {{ details.meaning }}</p>
                    <p><strong>Palavras-chave:</strong> {{ details.keywords }}</p>
                    <p class="symbol-description">{{ details.description }}</p>
                  </div>
                }
              </div>
              <div class="symbol-art-pane">
                @if (symbolModal.item && sampleArt(symbolModal.item.id); as art) { @if (symbolModal.kind === 'arcana') { <app-tarot-card class="sample-art" [art]="art" [loading]="'eager'" /> } @else { <figure class="sample-art zodiac-preview"><img [src]="art.src" [alt]="art.alt" decoding="async" /><figcaption>{{ art.caption }}</figcaption></figure> } }
                @else if (symbolModal.item) { <div class="art-pending" aria-live="polite"><p>{{ artPendingMessage(symbolModal.item.id) }}</p></div> }
              </div>
            </div>
            <div class="symbol-grid" [class.arcana-grid]="symbolModal.kind === 'arcana'" role="group" aria-label="Opções disponíveis">
              @for (item of symbolOptions(symbolModal.kind); track item.id) { <button type="button" [class.selected]="item.id === symbolModal.item?.id" [attr.aria-pressed]="item.id === symbolModal.item?.id" (click)="selectSymbolOption(item.id)">@if (symbolModal.kind === 'zodiac') { <img class="zodiac-emblem zodiac-option-emblem" [src]="zodiacIcon(item.id)" alt="" loading="lazy" decoding="async" /> } @else { <img class="arcana-symbol-icon" [src]="arcanaIcon(item.id)" alt="" loading="lazy" decoding="async" />}<span>{{ item.name }}</span>@if (item.id === symbolModal.item?.id) { <small>Selecionado</small> }</button> }
            </div>
            @if (symbolModal.kind === 'arcana' && symbolModal.item) { <button type="button" class="remove-symbol" (click)="removeSymbol()">Remover escolha</button> }
            <div class="actions"><button class="primary-button" type="button" [disabled]="!symbolModal.item" (click)="applySymbol()">Aplicar</button><button type="button" (click)="closeSymbol()">Voltar</button></div>
          </section>
        </div>
      }
      @if (demoNotification) { <aside class="demo-toast" role="status" aria-live="polite"><app-achievement-medallion [achievementId]="'platform-newcomer'" [name]="'Conquista desbloqueada'" [rarity]="'common'" [large]="true" /><div><strong>Conquista desbloqueada</strong><p>Prévia da notificação; seu legado não foi alterado.</p></div><button type="button" aria-label="Fechar notificação" (click)="closeDemoNotification()">×</button></aside> }
    </section>
  `,

})
export class ProfilePage implements OnInit, OnDestroy {
  readonly accounts = inject(LocalAccountService);
  readonly visualPreferences = inject(VisualPreferencesService);
  readonly avatarGroups = PROFILE_AVATAR_GROUPS;
  readonly achievements = ALL_ACHIEVEMENTS;
  get orderedAchievements() { return [...this.achievements].sort((a, b) => Number(!!this.achievementUnlock(b.id)) - Number(!!this.achievementUnlock(a.id))); }
  get featuredAchievements() { const rarity = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic']; return this.achievements.filter(a => !!this.achievementUnlock(a.id)).sort((a, b) => rarity.indexOf(b.rarity) - rarity.indexOf(a.rarity)).slice(0, 5); }
  readonly tabs: readonly { readonly id: string; readonly label: string; readonly icon: ArcanoIconName }[] = [
    { id: 'overview', label: 'Visão geral', icon: 'identity-seal' },
    { id: 'achievements', label: 'Conquistas', icon: 'achievement-medal' },
    { id: 'collection', label: 'Coleção', icon: 'ornate-key' },
    { id: 'history', label: 'Histórico de aventuras', icon: 'destiny-clock' },
    { id: 'settings', label: 'Configurações', icon: 'ritual-gear' },
  ];
  activeTab: string = 'overview';
  private previousBodyOverflow = '';
  profileEditOpen = false;
  profileEditSection: 'nickname' | 'description' | null = null;
  profileEditNickname = '';
  profileEditDescription = '';
  profileEditError = '';
  demoNotification = false;
  audioPreferences = { enabled: true, volume: 0.65 };
  accountCurrentPassword = '';
  accountNewPassword = '';
  accountConfirmPassword = '';
  accountMessage = '';
  constructor(private readonly profiles: LocalProfileService, private readonly images: ProfileImageService, private readonly audio: LegacyAudioService, private readonly achievementService: AchievementService, readonly usage: TimeTrackingService, private readonly route: ActivatedRoute, private readonly router: Router) { this.audioPreferences = { ...audio.preferences }; }
  private demoTimer: ReturnType<typeof setTimeout> | null = null;
  symbolModal: { kind: 'zodiac' | 'arcana'; item: SymbolOption | null } | null = null;
  pendingSymbols: { zodiacId?: string | null; arcanaId?: string | null } = {};
  profile: LocalProfile | null = null;
  mode: 'view' | 'create' | 'edit' | 'login' = 'view';
  get storedProfile(): LocalProfile | null { return this.profiles.profile; }
  username = '';
  selectedAvatar: ProfileAvatar = 'neutral';
  readonly creationSteps = [{ id: 1, label: 'Identidade' }, { id: 2, label: 'Foto e capa' }, { id: 3, label: 'Símbolos' }, { id: 4, label: 'Prévia' }] as const;
  get visibleCreationSteps() { return this.mode === 'create' ? [...this.creationSteps.slice(1)] : [...this.creationSteps]; }
  creationStep: 1 | 2 | 3 | 4 = 1;
  imageSource: 'preset' | 'custom' = 'preset';
  imagePreviewUrl: string | null = null;
  coverPreviewUrl: string | null = null;
  photoMenu: ProfilePhotoTarget | null = null;
  mobilePreview = false;
  headerMoreMenu = false;
  photoEditorTarget: ProfilePhotoTarget | null = null;
  photoEditorUrl: string | null = null;
  photoEditorError = '';
  photoPositionX = 50;
  photoPositionY = 50;
  private photoEditorBlob: Blob | null = null;
  coverError = '';
  errors: ProfileValidationErrors = {};
  reservedMessage = '';
  reservedExplanation = '';
  imageError = '';
  profilePersistenceError = '';
  private savedImageRef: string | null = null;
  private savedCoverRef: string | null = null;
  private selectedImage: Blob | null = null;
  private selectedCover: Blob | null = null;
  private coverRemovalPending = false;
  private readonly reservedMessagePicker = createReservedNicknameMessagePicker();
  private navigationSubscription: Subscription | null = null;
  @ViewChild('profileEditClose') private profileEditClose?: ElementRef<HTMLButtonElement>;
  @ViewChild('symbolClose') private symbolClose?: ElementRef<HTMLButtonElement>;
  @ViewChild('photoEditorClose') private photoEditorClose?: ElementRef<HTMLButtonElement>;
  private profileEditTrigger: HTMLElement | null = null;
  private symbolTrigger: HTMLElement | null = null;
  private photoEditorTrigger: HTMLElement | null = null;

  get canEditProfile(): boolean { return this.profiles.activeProfile !== null; }
  get currentDescription(): string {
    const description = this.profile?.description;
    return typeof description === 'string' && [...description].length <= 280
      ? description
      : 'Uma jornada de fantasia sombria, guiada pelos próprios símbolos.';
  }

  get chosenZodiacId(): string | null { return this.pendingSymbols.zodiacId === undefined ? this.profile?.zodiacId ?? null : this.pendingSymbols.zodiacId; }
  get chosenArcanaId(): string | null { return this.pendingSymbols.arcanaId === undefined ? this.profile?.arcanaId ?? null : this.pendingSymbols.arcanaId; }

  ngOnInit(): void {
    this.loadProfile();
    this.navigationSubscription = this.router.events?.pipe(filter((event) => event instanceof NavigationEnd)).subscribe(() => this.applyRouteState()) ?? null;
    this.route.queryParamMap.subscribe((params) => {
      const requested = params.get('mode');
      if (requested === 'edit') {
        this.mode = 'view';
        if (this.canEditProfile) { this.loadProfile(); setTimeout(() => this.editProfile()); }
        return;
      }
      if (requested === 'create') {
        this.enterCreationFlow();
      } else {
        this.mode = requested === 'edit' || requested === 'login' ? requested : 'view';
      }
      const tab = params.get('tab');
      if (tab === 'achievements' || tab === 'collection' || tab === 'history' || tab === 'overview' || tab === 'settings') this.activeTab = tab;
      if (this.mode === 'edit' && this.profiles.activeProfile) this.loadProfile();
    });
  }
  resumeProfile(): void { this.profiles.activate(); void this.router.navigate(['/perfil']); }
  @HostListener('document:keydown.escape') onEscape(): void {
    if (this.symbolModal) this.closeSymbol();
    else if (this.photoEditorTarget) this.closePhotoEditor();
    else if (this.profileEditOpen) this.closeProfileEditor();
    else { this.photoMenu = null; this.headerMoreMenu = false; }
  }
  editProfile(): void {
    if (!this.canEditProfile || !this.profile) return;
    this.profileEditTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.profileEditError = '';
    this.profileEditSection = null;
    this.previousBodyOverflow = document.body.style.overflow;
    this.profileEditOpen = true;
    document.body.style.overflow = 'hidden';
    setTimeout(() => this.profileEditClose?.nativeElement.focus());
  }
  closeProfileEditor(): void {
    this.cancelProfileEditSection();
    this.profileEditOpen = false;
    document.body.style.overflow = this.previousBodyOverflow;
    this.profileEditError = '';
    this.profileEditTrigger?.focus();
    this.profileEditTrigger = null;
  }
  beginProfileEditSection(section: 'nickname' | 'description'): void {
    if (!this.canEditProfile || !this.profile) return;
    this.profileEditError = '';
    this.profileEditSection = section;
    this.profileEditNickname = this.profile.username;
    this.profileEditDescription = this.currentDescription;
  }
  cancelProfileEditSection(): void {
    this.profileEditSection = null;
    this.profileEditNickname = this.profile?.username ?? '';
    this.profileEditDescription = this.currentDescription;
    this.profileEditError = '';
  }
  saveProfileEditSection(): void {
    const current = this.profile;
    if (!this.canEditProfile || !current || !this.profileEditSection) return;
    const section = this.profileEditSection;
    const nickname = this.profileEditNickname.trim();
    const allowReservedCreator = current.creatorIdentity === 'creator'
      && this.normalizeName(nickname) === this.normalizeName(current.username);
    if (section === 'nickname' && !validateNickname(nickname, { allowReservedCreator }).valid) {
      const result = validateNickname(nickname, { allowReservedCreator });
      this.profileEditError = result.error === 'reserved'
        ? 'Este nickname é reservado exclusivamente à Criadora. Escolha outro nome.'
        : 'Use um nickname entre 2 e 24 caracteres.';
      return;
    }
    const changes = section === 'nickname'
      ? { username: nickname }
      : { description: this.profileEditDescription.trim() };
    const updated = this.profiles.updateDetails(changes);
    if (!updated) { this.profileEditError = 'Não foi possível salvar esta alteração. Os dados anteriores foram preservados.'; return; }
    this.profile = updated;
    this.username = updated.username;
    this.profileEditSection = null;
    this.profileEditError = '';
  }
  editModalPhoto(target: ProfilePhotoTarget): void {
    if (!this.canEditProfile) return;
    this.openPhotoPicker(target);
  }
  removeSymbolFromProfile(): void {
    if (!this.canEditProfile || !this.profile) return;
    const changes = { zodiacId: this.profile.zodiacId ?? null, arcanaId: null, coverImageRef: this.profile.coverImageRef ?? null };
    const updated = this.profiles.updatePersonalization(changes);
    if (!updated) { this.profileEditError = 'Não foi possível remover o arcano. Os dados anteriores foram preservados.'; return; }
    this.profile = updated;
    this.profileEditError = '';
  }
  trapProfileEditorFocus(event: KeyboardEvent): void {
    const dialog = event.currentTarget as HTMLElement;
    if (event.key !== 'Tab' || (dialog.classList.contains('profile-edit-dialog') && (this.symbolModal || this.photoEditorTarget))) return;
    const controls = [...dialog.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), textarea:not([disabled])')];
    if (!controls.length) return;
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
  startCreation(): void { void this.router.navigate(['/perfil'], { queryParams: { mode: 'create' } }); }
  startLogin(): void { void this.router.navigate(['/perfil'], { queryParams: { mode: 'login' } }); }
  cancelFlow(): void { void this.router.navigate(['/']); }
  leaveProfileSetup(): void { void this.router.navigate(['/']); }
  ngOnDestroy(): void { if (this.profileEditOpen) document.body.style.overflow = this.previousBodyOverflow; this.closePhotoEditor(false); this.revokePreviewUrl(); this.revokeCoverPreviewUrl(); this.navigationSubscription?.unsubscribe(); if (this.demoTimer) clearTimeout(this.demoTimer); }

  private applyRouteState(): void {
    const params = this.router.parseUrl(this.router.url).queryParams;
    const requested = params['mode'];
    if (requested === 'edit') {
      this.mode = 'view';
      if (this.canEditProfile) { this.loadProfile(); if (!this.profileEditOpen) setTimeout(() => this.editProfile()); }
      return;
    }
    if (requested === 'create') {
      this.enterCreationFlow();
      return;
    }
    this.mode = requested === 'edit' || requested === 'login' ? requested : 'view';
    const tab = params['tab'];
    if (tab === 'achievements' || tab === 'collection' || tab === 'history' || tab === 'overview' || tab === 'settings') this.activeTab = tab;
  }

  private enterCreationFlow(): void {
    if (!this.accounts.signedIn) {
      this.mode = 'view';
      void this.router.navigate(['/']);
      return;
    }
    const existingProfile = this.profiles.profile;
    if (existingProfile) {
      this.mode = this.profiles.activeProfile ? 'view' : 'login';
      this.loadProfile();
      return;
    }
    this.mode = 'create';
    this.username = this.accounts.activeNickname ?? '';
    this.creationStep = 2;
    this.loadProfile();
  }

  async save(): Promise<void> {
    this.clearErrors();
    const allowReservedNickname = (this.profile?.creatorIdentity === 'creator')
      && this.normalizeName(this.username) === this.normalizeName(this.profile?.username ?? this.username);
    const nickname = validateNickname(this.username, { allowReservedCreator: allowReservedNickname });
    const imageSelection: ProfileImageSelection = this.imageSource === 'custom'
      ? { source: 'custom', imageRef: this.savedImageRef ?? '' }
      : { source: 'preset' };
    this.errors = validateProfile(this.username, this.selectedAvatar, {
      allowReservedNickname,
      zodiacId: this.chosenZodiacId,
      requireZodiac: true,
      allowLegacyAvatar: true,
      imageSelection: this.imageSource === 'custom' && this.selectedImage
        ? { source: 'custom', imageRef: 'pending-image' }
        : imageSelection,
    });
    if (!nickname.valid && nickname.error === 'reserved') {
      this.reservedMessage = this.reservedMessagePicker();
      this.reservedExplanation = 'Este nickname é reservado exclusivamente à Criadora. Escolha outro nome.';
    }
    if (this.imageSource === 'custom' && !this.selectedImage && !this.savedImageRef) {
      this.errors.customImage = 'Envie uma foto antes de salvar o perfil.';
    }
    if (Object.keys(this.errors).length > 0) return;

    let newImageRef = this.savedImageRef;
    let newlyStoredImage = false;
    let newCoverRef = this.savedCoverRef;
    const oldCoverRef = this.profile?.coverImageRef ?? null;
    let newlyStoredCover = false;
      if (this.coverRemovalPending) newCoverRef = null;
    try {
      if (this.imageSource === 'custom' && this.selectedImage) {
        newImageRef = await this.images.save(this.selectedImage);
        newlyStoredImage = true;
      }
      if (this.selectedCover) { newCoverRef = await this.images.save(this.selectedCover); newlyStoredCover = true; }
      const selection: ProfileImageSelection = this.imageSource === 'custom'
        ? { source: 'custom', imageRef: newImageRef! }
        : { source: 'preset' };
      const oldImageRef = this.profile?.customImageRef ?? null;
      let savedProfile = this.profiles.save(this.username, 'neutral', selection, { zodiacId: this.chosenZodiacId, arcanaId: this.chosenArcanaId });
      if ((newCoverRef !== (savedProfile.coverImageRef ?? null) || this.coverRemovalPending) && (newCoverRef || this.coverRemovalPending)) savedProfile = this.profiles.updatePersonalization({ zodiacId: savedProfile.zodiacId ?? null, arcanaId: savedProfile.arcanaId ?? null, coverImageRef: newCoverRef }) ?? savedProfile;
      if (Object.keys(this.pendingSymbols).length) this.profile = this.profiles.updatePersonalization({
        zodiacId: 'zodiacId' in this.pendingSymbols ? this.pendingSymbols.zodiacId! : savedProfile.zodiacId ?? null,
        arcanaId: 'arcanaId' in this.pendingSymbols ? this.pendingSymbols.arcanaId! : savedProfile.arcanaId ?? null,
        coverImageRef: savedProfile.coverImageRef ?? null,
      }) ?? savedProfile;
      else this.profile = savedProfile;
      this.pendingSymbols = {};
      this.accounts.clearProfileDraft();
      this.savedCoverRef = this.profile.coverImageRef ?? null;
      this.selectedCover = null;
      if (oldCoverRef && oldCoverRef !== this.savedCoverRef) await this.images.remove(oldCoverRef).catch(() => undefined);
      this.username = this.profile.username;
      this.savedImageRef = this.profile.customImageRef ?? null;
      this.selectedImage = null;
      if (this.imageSource === 'preset') this.revokePreviewUrl();
      if (oldImageRef && oldImageRef !== this.savedImageRef) await this.images.remove(oldImageRef).catch(() => undefined);
      this.errors = {};
      this.imageError = '';
      if (this.mode === 'create') void this.router.navigate(['/perfil']);
    } catch (error) {
      if (newlyStoredCover && newCoverRef) await this.images.remove(newCoverRef).catch(() => undefined);
      if (newlyStoredImage && newImageRef) await this.images.remove(newImageRef).catch(() => undefined);
      const code = error instanceof Error ? error.message : '';
      if (code === 'profile-data-invalid' || code === 'profile-data-incompatible' || code === 'profile-storage-unavailable') {
        this.profilePersistenceError = code === 'profile-storage-unavailable'
          ? 'O armazenamento do perfil est\u00e1 indispon\u00edvel. Habilite o armazenamento local e tente novamente; nenhum dado foi substitu\u00eddo.'
          : code === 'profile-data-incompatible'
            ? 'Os dados do perfil pertencem a uma vers\u00e3o incompat\u00edvel e foram preservados. Recupere uma c\u00f3pia compat\u00edvel antes de salvar.'
            : 'Os dados do perfil local est\u00e3o inv\u00e1lidos ou corrompidos e foram preservados. Recupere uma c\u00f3pia v\u00e1lida antes de salvar.';
        return;
      }
      this.errors = validateProfile(this.username, this.selectedAvatar, {
        allowReservedNickname,
        zodiacId: this.chosenZodiacId,
        allowLegacyAvatar: true,
        imageSelection: this.imageSource === 'custom' ? { source: 'custom', imageRef: this.savedImageRef ?? '' } : { source: 'preset' },
      });
      if (this.imageSource === 'custom' && !this.savedImageRef && !this.selectedImage) this.errors.customImage = this.errorMessage(error);
      else if (Object.keys(this.errors).length === 0) this.errors.customImage = this.errorMessage(error);
    }
  }

  async selectImage(event: Event): Promise<void> {
    this.imageError = '';
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      await this.images.validate(file);
      const previousRef = this.savedImageRef;
      this.savedImageRef = await this.images.save(file);
      this.selectedImage = null;
      this.setPreviewUrl(URL.createObjectURL(file));
      this.imageSource = 'custom';
      this.accounts.updateProfileDraft({ imageRef: this.savedImageRef });
      if (!this.profile && previousRef && previousRef !== this.savedImageRef) await this.images.remove(previousRef).catch(() => undefined);
      this.errors = {};
      this.imageError = '';
    } catch (error) {
      this.imageError = this.errorMessage(error);
      this.errors.customImage = this.imageError;
    }
  }

  async selectCover(event: Event): Promise<void> {
    this.coverError = '';
      this.coverRemovalPending = false;
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      await this.images.validate(file);
      const previousRef = this.savedCoverRef;
      this.savedCoverRef = await this.images.save(file);
      this.selectedCover = null;
      this.accounts.updateProfileDraft({ coverImageRef: this.savedCoverRef });
      if (!this.profile && previousRef && previousRef !== this.savedCoverRef) await this.images.remove(previousRef).catch(() => undefined);
      this.setCoverPreviewUrl(URL.createObjectURL(file));
    }
    catch (error) { this.coverError = this.errorMessage(error); }
  }

  togglePhotoMenu(target: ProfilePhotoTarget): void { this.photoMenu = this.photoMenu === target ? null : target; }
  openMoreAction(target: ProfilePhotoTarget | 'settings'): void {
    this.headerMoreMenu = false;
    if (target === 'settings') { this.activeTab = 'settings'; return; }
    this.photoMenu = target;
  }
  toggleMobilePreview(): void { this.mobilePreview = !this.mobilePreview; this.headerMoreMenu = false; this.photoMenu = null; }

  openPhotoPicker(target: ProfilePhotoTarget): void {
    this.photoMenu = null;
    this.photoEditorTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.getElementById(`${target}-photo-picker`)?.click();
  }

  async onHeaderPhotoSelected(event: Event, target: ProfilePhotoTarget): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.photoEditorError = '';
    try {
      await this.images.validate(file);
      this.photoEditorBlob = file;
      this.setPhotoEditorUrl(URL.createObjectURL(file));
      this.photoEditorTarget = target;
      this.setPhotoPosition(target === 'avatar' ? this.profile?.avatarPosition : this.profile?.coverPosition);
      setTimeout(() => this.photoEditorClose?.nativeElement.focus());
    } catch (error) {
      this.photoEditorError = this.errorMessage(error);
      this.photoEditorTarget = null;
    }
  }

  beginPhotoReposition(target: ProfilePhotoTarget): void {
    const url = target === 'avatar' ? this.imagePreviewUrl : this.coverPreviewUrl;
    if (!url) { this.openPhotoPicker(target); return; }
    this.photoMenu = null;
    this.photoEditorTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.photoEditorBlob = null;
    this.setPhotoEditorUrl(url);
    this.photoEditorTarget = target;
    this.photoEditorError = '';
    this.setPhotoPosition(target === 'avatar' ? this.profile?.avatarPosition : this.profile?.coverPosition);
    setTimeout(() => this.photoEditorClose?.nativeElement.focus());
  }

  async savePhotoEditor(): Promise<void> {
    const target = this.photoEditorTarget;
    if (!target || !this.profile) return;
    let newRef: string | null = null;
    const oldRef = target === 'avatar' ? this.profile.customImageRef ?? null : this.profile.coverImageRef ?? null;
    const position = `${this.photoPositionX}% ${this.photoPositionY}%`;
    try {
      if (this.photoEditorBlob) newRef = await this.images.save(this.photoEditorBlob);
      const updated = target === 'avatar'
        ? this.profiles.updateAvatarPhoto(newRef ?? oldRef, position, this.photoEditorBlob !== null)
        : this.profiles.updateCoverPhoto(newRef ?? oldRef, position, this.photoEditorBlob !== null);
      if (!updated) throw new Error('Não foi possível salvar a foto. Os dados anteriores foram mantidos.');
      this.profile = updated;
      if (target === 'avatar' && newRef) {
        this.imageSource = 'custom';
        this.savedImageRef = newRef;
        this.setPreviewUrl(URL.createObjectURL(this.photoEditorBlob!));
      }
      if (target === 'cover' && newRef) {
        this.savedCoverRef = newRef;
        this.setCoverPreviewUrl(URL.createObjectURL(this.photoEditorBlob!));
      }
      if (oldRef && newRef && oldRef !== newRef) await this.images.remove(oldRef).catch(() => undefined);
      this.closePhotoEditor();
    } catch (error) {
      if (newRef) await this.images.remove(newRef).catch(() => undefined);
      this.photoEditorError = this.errorMessage(error);
    }
  }

  async removeProfilePhoto(target: ProfilePhotoTarget): Promise<void> {
    if (!this.profile) return;
    const oldRef = target === 'avatar' ? this.profile.customImageRef ?? null : this.profile.coverImageRef ?? null;
    try {
      const updated = target === 'avatar'
        ? this.profiles.updateAvatarPhoto(null, '50% 50%', true)
        : this.profiles.updateCoverPhoto(null, '50% 50%', true);
      if (!updated) throw new Error('Não foi possível atualizar o perfil. Os dados anteriores foram mantidos.');
      this.profile = updated;
      this.photoMenu = null;
      if (target === 'avatar') { this.imageSource = 'preset'; this.savedImageRef = null; this.revokePreviewUrl(); }
      else { this.savedCoverRef = null; this.revokeCoverPreviewUrl(); }
      if (oldRef) await this.images.remove(oldRef).catch(() => undefined);
    } catch (error) {
      this.photoEditorError = this.errorMessage(error);
    }
  }

  closePhotoEditor(restoreFocus = true): void {
    if (this.photoEditorUrl && this.photoEditorUrl !== this.imagePreviewUrl && this.photoEditorUrl !== this.coverPreviewUrl) URL.revokeObjectURL(this.photoEditorUrl);
    this.photoEditorTarget = null;
    this.photoEditorUrl = null;
    this.photoEditorBlob = null;
    this.photoEditorError = '';
    const trigger = this.photoEditorTrigger;
    this.photoEditorTrigger = null;
    if (restoreFocus && trigger?.isConnected) setTimeout(() => trigger.focus());
  }

  private setPhotoEditorUrl(url: string): void {
    if (this.photoEditorUrl && this.photoEditorUrl !== this.imagePreviewUrl && this.photoEditorUrl !== this.coverPreviewUrl) URL.revokeObjectURL(this.photoEditorUrl);
    this.photoEditorUrl = url;
  }

  private setPhotoPosition(value: string | undefined): void {
    const match = value?.match(/^(\d{1,3})%\s+(\d{1,3})%$/);
    this.photoPositionX = match ? Math.min(100, Number(match[1])) : 50;
    this.photoPositionY = match ? Math.min(100, Number(match[2])) : 50;
  }

  async removeCover(): Promise<void> {
    const previousRef = this.savedCoverRef;
    this.selectedCover = null;
    this.coverRemovalPending = true;
    this.savedCoverRef = null;
    this.accounts.updateProfileDraft({ coverImageRef: null });
    if (!this.profile && previousRef) await this.images.remove(previousRef).catch(() => undefined);
    if (this.profile) this.profile = { ...this.profile, coverImageRef: null };
    this.revokeCoverPreviewUrl();
  }

  async removeCustomImage(): Promise<void> {
    const imageRef = this.savedImageRef;
    if (this.profile && imageRef) {
      try {
        this.profile = this.profiles.updateImage('neutral', { source: 'preset' }) ?? this.profile;
        await this.images.remove(imageRef).catch(() => undefined);
      } catch (error) {
        this.imageError = this.errorMessage(error);
        return;
      }
    }
    if (!this.profile && imageRef) await this.images.remove(imageRef).catch(() => undefined);
    this.savedImageRef = null;
    this.accounts.updateProfileDraft({ imageRef: null });
    this.selectedImage = null;
    this.imageSource = 'preset';
    this.revokePreviewUrl();
    this.imageError = '';
    this.errors = {};
  }

  async deleteProfile(): Promise<void> {
    if (!this.profile || !window.confirm('Excluir este perfil local? Esta ação não pode ser desfeita.')) return;
    const imageRef = this.profile.customImageRef;
    const coverRef = this.profile.coverImageRef;
    this.profiles.delete();
    if (imageRef) await this.images.remove(imageRef).catch(() => undefined);
    if (coverRef) await this.images.remove(coverRef).catch(() => undefined);
    this.profile = null;
    this.pendingSymbols = {};
    this.username = '';
    this.selectedAvatar = PROFILE_AVATARS[0];
    this.imageSource = 'preset';
    this.savedImageRef = null;
    this.savedCoverRef = null;
    this.coverRemovalPending = false;
    this.selectedCover = null;
    this.revokeCoverPreviewUrl();
    this.selectedImage = null;
    this.revokePreviewUrl();
    this.imageError = '';
    this.errors = {};
  }

  selectAvatar(avatar: ProfileAvatar): void { this.selectedAvatar = avatar; this.clearErrors(); }
  clearErrors(): void { this.errors = {}; this.reservedMessage = ''; this.reservedExplanation = ''; this.profilePersistenceError = ''; }
  avatarLabel(avatar: string): string { return findProfileAvatar(avatar)?.name ?? avatar; }
  zodiacIcon(id: string): string {
    const sign = id.startsWith('zodiac-') ? id.slice('zodiac-'.length) : '';
    const signs = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'];
    return signs.includes(sign) ? `assets/mystic/zodiac-icons/${sign}.svg` : '';
  }
  arcanaIcon(id: string): string {
    const arcana = MAJOR_ARCANA_AVATARS.find((item) => item.id === id);
    return arcana ? `assets/mystic/arcana-icons/${id.slice('arcana-'.length)}.svg` : '';
  }
  symbolName(id: string | null | undefined): string { return id ? this.avatarLabel(id) : ''; }
  arcanaNumber(id: string): string { const numbers: Record<string, string> = { fool: '0', magician: 'I', 'high-priestess': 'II', empress: 'III', emperor: 'IV', hierophant: 'V', lovers: 'VI', chariot: 'VII', strength: 'VIII', hermit: 'IX', wheel: 'X', justice: 'XI', hanged: 'XII', death: 'XIII', temperance: 'XIV', devil: 'XV', tower: 'XVI', star: 'XVII', moon: 'XVIII', sun: 'XIX', judgement: 'XX', world: 'XXI' }; return numbers[id.replace('arcana-', '')] ?? ''; }
  openSymbol(kind: 'zodiac' | 'arcana'): void {
    const group = PROFILE_AVATAR_GROUPS.find((entry) => entry.id === (kind === 'zodiac' ? 'zodiac' : 'arcana'))!;
    const existingId = kind === 'zodiac' ? this.chosenZodiacId : this.chosenArcanaId;
    const item = group.avatars.find((entry) => entry.id === existingId) ?? null;
    this.profileEditError = '';
    this.symbolTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.symbolModal = { kind, item };
    setTimeout(() => this.symbolClose?.nativeElement.focus());
  }
  symbolOptions(kind: 'zodiac' | 'arcana'): readonly SymbolOption[] {
    const group = PROFILE_AVATAR_GROUPS.find((entry) => entry.id === (kind === 'zodiac' ? 'zodiac' : 'arcana'))!;
    return group.avatars as unknown as readonly SymbolOption[];
  }
  selectSymbolOption(id: ProfileAvatar): void {
    if (this.symbolModal) this.symbolModal = { kind: this.symbolModal.kind, item: findProfileAvatar(id) ?? null };
  }
  symbolDetails(id: string): { archetype: string; meaning: string; keywords: string; description: string } {
    const zodiac: Record<string, [string,string,string,string]> = {
      'zodiac-aries':['Fogo','21 de março – 19 de abril','iniciativa, coragem, impulso','O carneiro simboliza o começo da jornada e a força de avançar.'], 'zodiac-taurus':['Terra','20 de abril – 20 de maio','estabilidade, sentidos, persistência','O touro evoca firmeza, cultivo e vínculo com o mundo material.'], 'zodiac-gemini':['Ar','21 de maio – 20 de junho','curiosidade, troca, versatilidade','Os gêmeos representam diálogo, aprendizado e perspectivas múltiplas.'], 'zodiac-cancer':['Água','21 de junho – 22 de julho','cuidado, memória, proteção','O caranguejo reúne sensibilidade, abrigo e ligação com as raízes.'], 'zodiac-leo':['Fogo','23 de julho – 22 de agosto','expressão, generosidade, vitalidade','O leão representa presença, criatividade e calor compartilhado.'], 'zodiac-virgo':['Terra','23 de agosto – 22 de setembro','discernimento, serviço, método','A donzela simboliza atenção aos detalhes e cuidado artesanal.'], 'zodiac-libra':['Ar','23 de setembro – 22 de outubro','equilíbrio, acordo, beleza','A balança evoca ponderação, reciprocidade e busca de harmonia.'], 'zodiac-scorpio':['Água','23 de outubro – 21 de novembro','intensidade, transformação, profundidade','O escorpião representa regeneração, mistério e força interior.'], 'zodiac-sagittarius':['Fogo','22 de novembro – 21 de dezembro','busca, liberdade, horizonte','O arqueiro aponta para exploração, sentido e ampliação de horizontes.'], 'zodiac-capricorn':['Terra','22 de dezembro – 19 de janeiro','disciplina, ambição, constância','A cabra montesa simboliza esforço paciente e construção duradoura.'], 'zodiac-aquarius':['Ar','20 de janeiro – 18 de fevereiro','inovação, comunidade, visão','O portador da água evoca ideias novas e ideais coletivos.'], 'zodiac-pisces':['Água','19 de fevereiro – 20 de março','imaginação, empatia, transcendência','Os peixes representam sensibilidade, sonho e fluidez.']
    };
    const arcana: Record<string, [string,string,string,string]> = {
      'arcana-fool':['O viajante','Começos, espontaneidade e abertura ao desconhecido','potencial, confiança, jornada','Uma figura à beira do caminho simboliza o primeiro passo e suas possibilidades.'], 'arcana-magician':['O artífice','Vontade, habilidade e ação consciente','iniciativa, foco, criação','O Mago reúne recursos e transforma intenção em gesto.'], 'arcana-high-priestess':['A guardiã do mistério','Intuição, saber interior e o que permanece velado','silêncio, percepção, mistério','A Sacerdotisa convida à escuta e à contemplação do invisível.'], 'arcana-empress':['A nutridora','Fertilidade, abundância e criação','cuidado, natureza, fecundidade','A Imperatriz representa a força criativa que nutre e faz florescer.'], 'arcana-emperor':['O soberano','Estrutura, autoridade e estabilidade','ordem, limite, liderança','O Imperador simboliza organização e responsabilidade.'], 'arcana-hierophant':['O mestre','Tradição, ensino e valores compartilhados','sabedoria, rito, comunidade','O Hierofante representa transmissão de conhecimento e costumes.'], 'arcana-lovers':['A escolha','Vínculos, valores e decisões alinhadas','união, escolha, harmonia','Os Enamorados falam de encontro e escolhas feitas com consciência.'], 'arcana-chariot':['O conquistador','Direção, determinação e domínio do movimento','avanço, disciplina, triunfo','O Carro simboliza conduzir forças distintas rumo a um propósito.'], 'arcana-strength':['A domadora','Coragem serena, compaixão e força interior','bravura, paciência, domínio','A Força mostra firmeza guiada pela gentileza.'], 'arcana-hermit':['O buscador','Introspecção, prudência e orientação interior','recolhimento, busca, sabedoria','O Eremita ilumina o caminho por meio da reflexão.'], 'arcana-wheel':['O ciclo','Mudança, ciclos e movimento do destino','virada, ciclo, oportunidade','A Roda evoca os ritmos mutáveis e os pontos de virada.'], 'arcana-justice':['A julgadora','Equilíbrio, responsabilidade e consequência','verdade, medida, decisão','A Justiça representa avaliação lúcida e responsabilidade.'], 'arcana-hanged':['O contemplativo','Pausa, entrega e mudança de perspectiva','suspensão, sacrifício, visão','O Enforcado sugere olhar o mundo de um ângulo diferente.'], 'arcana-death':['A transformadora','Encerramento, transição e renovação','fim, mudança, renascimento','A Morte simboliza a passagem necessária para um novo ciclo.'], 'arcana-temperance':['A alquimista','Moderação, integração e equilíbrio','harmonia, paciência, mistura','A Temperança reúne opostos com cuidado e medida.'], 'arcana-devil':['A sombra','Apego, tentação e reconhecimento das amarras','desejo, sombra, libertação','O Diabo convida a reconhecer vínculos e recuperar autonomia.'], 'arcana-tower':['A revelação','Ruptura, revelação e estruturas abaladas','choque, verdade, mudança','A Torre representa a queda do que já não pode se sustentar.'], 'arcana-star':['A esperança','Renovação, inspiração e confiança','esperança, cura, serenidade','A Estrela oferece imagem de orientação e renovação após a crise.'], 'arcana-moon':['O inconsciente','Sonhos, incerteza e imaginação','mistério, sonho, intuição','A Lua atravessa o território ambíguo entre receio e intuição.'], 'arcana-sun':['A vitalidade','Clareza, alegria e realização','luz, sucesso, vitalidade','O Sol simboliza lucidez, energia e celebração da vida.'], 'arcana-judgement':['O chamado','Despertar, avaliação e renovação','chamado, despertar, absolvição','O Julgamento evoca reconhecer o passado e responder a um chamado.'], 'arcana-world':['A realização','Conclusão, integração e plenitude','fecho, integração, realização','O Mundo representa completar um ciclo e integrar a jornada.']
    };
    const row = (id.startsWith('zodiac-') ? zodiac[id] : arcana[id]) ?? ['Símbolo','Interpretação tradicional','reflexão, símbolo, jornada','Uma referência simbólica tradicional, apresentada para consulta estética.'];
    return { archetype: row[0], meaning: row[1], keywords: row[2], description: row[3] };
  }
  removeSymbol(): void {
    if (!this.symbolModal) return;
    if (this.profile && this.mode === 'view' && this.symbolModal.kind === 'arcana') {
      const changes = { zodiacId: this.chosenZodiacId, arcanaId: null, coverImageRef: this.profile.coverImageRef ?? null };
      const updated = this.profiles.updatePersonalization(changes);
      if (!updated) { this.profileEditError = 'Não foi possível remover o arcano. Os dados anteriores foram preservados.'; return; }
      this.profile = updated;
      this.pendingSymbols = {};
    }
    if (this.mode !== 'view') this.pendingSymbols[this.symbolModal.kind === 'arcana' ? 'arcanaId' : 'zodiacId'] = null;
    if (this.mode === 'create') this.accounts.updateProfileDraft(this.symbolModal.kind === 'arcana' ? { arcanaId: null } : { zodiacId: null });
    this.closeSymbol();
  }
  closeSymbol(): void {
    this.symbolModal = null;
    const trigger = this.symbolTrigger;
    this.symbolTrigger = null;
    if (trigger?.isConnected) setTimeout(() => trigger.focus());
  }
  applySymbol(): void {
    if (!this.symbolModal?.item) return;
    const field = this.symbolModal.kind === 'zodiac' ? 'zodiacId' : 'arcanaId';
    this.pendingSymbols[field] = this.symbolModal.item.id;
    if (this.mode === 'create') this.accounts.updateProfileDraft(field === 'zodiacId'
      ? { zodiacId: this.symbolModal.item.id }
      : { arcanaId: this.symbolModal.item.id });
    if (this.profile && this.mode === 'view') {
      const changes = { zodiacId: this.chosenZodiacId, arcanaId: this.chosenArcanaId, coverImageRef: this.profile.coverImageRef ?? null };
      const updated = this.profiles.updatePersonalization(changes);
      if (!updated) { this.pendingSymbols = {}; this.profileEditError = 'Não foi possível salvar o símbolo. Os dados anteriores foram preservados.'; return; }
      this.profile = updated;
      this.pendingSymbols = {};
    } else if (this.profile) this.profile = { ...this.profile, ...this.pendingSymbols };
    this.profileEditError = '';
    this.closeSymbol();
  }
  symbolDescription(id: string): string { return `Interpretação simbólica tradicional associada a ${this.avatarLabel(id)}. É uma referência cultural e estética, não uma afirmação científica sobre personalidade.`; }
  rarityLabel(rarity: AchievementRarity): string { return ({ common: 'Comum', uncommon: 'Incomum', rare: 'Rara', epic: 'Épica', legendary: 'Lendária', mythic: 'Mítica' })[rarity]; }
  achievementUnlock(id: string) { return this.achievementService.unlocked.find((entry) => entry.achievementId === id) ?? null; }
  updateAudio(changes: Partial<typeof this.audioPreferences>): void { this.audioPreferences = { ...this.audioPreferences, ...changes }; this.audio.savePreferences(this.audioPreferences); }
  testNotification(): void { this.demoNotification = true; this.audio.playTest(); if (this.demoTimer) clearTimeout(this.demoTimer); this.demoTimer = setTimeout(() => { this.demoNotification = false; this.demoTimer = null; }, 5000); }
  closeDemoNotification(): void { this.demoNotification = false; if (this.demoTimer) clearTimeout(this.demoTimer); this.demoTimer = null; }
  async changeAccountPassword(): Promise<void> {
    this.accountMessage = '';
    if (this.accountNewPassword !== this.accountConfirmPassword) { this.accountMessage = 'As novas senhas não coincidem.'; return; }
    try {
      await this.accounts.changePassword(this.accountCurrentPassword, this.accountNewPassword);
      this.accountCurrentPassword = '';
      this.accountNewPassword = '';
      this.accountConfirmPassword = '';
      this.accountMessage = 'Senha alterada neste navegador.';
    } catch (error) {
      this.accountMessage = error instanceof Error && error.message === 'password-invalid' ? 'A nova senha precisa ter ao menos 10 caracteres.' : 'Não foi possível validar a senha atual.';
    }
  }
  async deleteAccount(): Promise<void> {
    if (!window.confirm('Excluir esta conta local e o perfil associado? Esta ação não pode ser desfeita.')) return;
    const imageRef = this.profile?.customImageRef ?? this.accounts.profileDraft?.imageRef ?? null;
    const coverRef = this.profile?.coverImageRef ?? this.accounts.profileDraft?.coverImageRef ?? null;
    this.profiles.delete();
    this.accounts.deleteAccount();
    if (imageRef) await this.images.remove(imageRef).catch(() => undefined);
    if (coverRef) await this.images.remove(coverRef).catch(() => undefined);
    await this.router.navigate(['/']);
  }
  formatDuration(milliseconds: number): string { const minutes = Math.floor(milliseconds / 60_000); const hours = Math.floor(minutes / 60); const rest = minutes % 60; return `${hours}h ${rest.toString().padStart(2, '0')}min`; }

  nextStep(): void {
    if (this.creationStep === 1) {
      const nickname = validateNickname(this.username, { allowReservedCreator: (this.profile?.creatorIdentity === 'creator') && this.normalizeName(this.username) === this.normalizeName(this.profile?.username ?? this.username) });
      if (!nickname.valid) { this.errors = { ...this.errors, username: nickname.error === 'reserved' ? 'Esse nickname é reservado e não pode ser usado.' : 'Use um nome entre 2 e 24 caracteres.' }; return; }
    }
    if (this.creationStep === 2 && this.imageSource === 'custom' && !this.selectedImage && !this.savedImageRef) { this.errors.customImage = 'Envie uma foto ou escolha o retrato neutro para continuar.'; return; }
    if (this.creationStep === 3 && !this.chosenZodiacId) { this.errors.zodiac = 'Escolha seu signo do zodíaco para finalizar o perfil.'; return; }
    if (this.creationStep < 4) this.creationStep = (this.creationStep + 1) as 1 | 2 | 3 | 4;
    this.errors = { ...this.errors, zodiac: undefined };
  }

  previousStep(): void { if (this.mode === 'create' && this.creationStep === 2) { this.leaveProfileSetup(); return; } if (this.creationStep > 1) this.creationStep = (this.creationStep - 1) as 1 | 2 | 3 | 4; }
  goToStep(step: 1 | 2 | 3 | 4): void { if (step <= this.creationStep) this.creationStep = step; else if (step === this.creationStep + 1) this.nextStep(); }

  sampleArt(id: string): { src: string; alt: string; caption: string; number?: string } | null {
    const samples: Record<string, { src: string; alt: string; caption: string; number?: string }> = {
      'zodiac-aries': { src: 'assets/mystic/zodiac-aries-sample.png', alt: 'Ilustração em gravura astral de Áries', caption: 'Amostra artística · Áries' },
      'zodiac-taurus': { src: 'assets/mystic/zodiac-taurus-sample.png', alt: 'Ilustração em gravura astral de Touro', caption: 'Amostra artística · Touro' },
      'zodiac-gemini': { src: 'assets/mystic/zodiac-gemini-sample.png', alt: 'Ilustração em gravura astral de Gêmeos', caption: 'Amostra artística · Gêmeos' },
      'zodiac-cancer': { src: 'assets/mystic/zodiac-cancer-sample.png', alt: 'Ilustração em gravura astral de Câncer', caption: 'Amostra artística · Câncer' },
      'zodiac-leo': { src: 'assets/mystic/zodiac-leo-sample.png', alt: 'Ilustração em gravura astral de Leão', caption: 'Amostra artística · Leão' },
      'zodiac-virgo': { src: 'assets/mystic/zodiac-virgo-sample.png', alt: 'Ilustração em gravura astral de Virgem', caption: 'Amostra artística · Virgem' },
      'zodiac-libra': { src: 'assets/mystic/zodiac-libra-sample.png', alt: 'Ilustração em gravura astral de Libra', caption: 'Amostra artística · Libra' },
      'zodiac-scorpio': { src: 'assets/mystic/zodiac-scorpio-sample.png', alt: 'Ilustração em gravura astral de Escorpião', caption: 'Amostra artística · Escorpião' },
      'zodiac-sagittarius': { src: 'assets/mystic/zodiac-sagittarius-sample.png', alt: 'Ilustração em gravura astral de Sagitário', caption: 'Amostra artística · Sagitário' },
      'zodiac-capricorn': { src: 'assets/mystic/zodiac-capricorn-sample.png', alt: 'Ilustração em gravura astral de Capricórnio', caption: 'Amostra artística · Capricórnio' },
      'zodiac-aquarius': { src: 'assets/mystic/zodiac-aquarius-sample.png', alt: 'Ilustração em gravura astral de Aquário', caption: 'Amostra artística · Aquário' },
      'zodiac-pisces': { src: 'assets/mystic/zodiac-pisces-sample.png', alt: 'Ilustração em gravura astral de Peixes', caption: 'Amostra artística · Peixes' },
      'arcana-fool': { src: 'assets/mystic/arcana-fool-sample.png', alt: 'Gravura mística de O Louco, viajante diante de um precipício', caption: 'O Louco', number: '0' },
      'arcana-magician': { src: 'assets/mystic/arcana-magician-sample.png', alt: 'Gravura mística de O Mago diante de seu altar', caption: 'O Mago', number: 'I' },
      'arcana-high-priestess': { src: 'assets/mystic/arcana-high-priestess-sample.png', alt: 'Gravura mística da Sacerdotisa entre dois pilares', caption: 'A Sacerdotisa', number: 'II' },
      'arcana-empress': { src: 'assets/mystic/arcana-empress-sample.png', alt: 'Gravura mística da Imperatriz em seu jardim', caption: 'A Imperatriz', number: 'III' },
      'arcana-emperor': { src: 'assets/mystic/arcana-emperor-sample.png', alt: 'Gravura mística do Imperador em seu trono', caption: 'O Imperador', number: 'IV' },
      'arcana-hierophant': { src: 'assets/mystic/arcana-hierophant-sample.png', alt: 'Gravura mística do Hierofante diante de dois acólitos', caption: 'O Hierofante', number: 'V' },
      'arcana-lovers': { src: 'assets/mystic/arcana-lovers-sample.png', alt: 'Gravura mística dos Enamorados sob um anjo', caption: 'Os Enamorados', number: 'VI' },
      'arcana-chariot': { src: 'assets/mystic/arcana-chariot-sample.png', alt: 'Gravura mística do Carro puxado por duas esfinges', caption: 'O Carro', number: 'VII' },
      'arcana-strength': { src: 'assets/mystic/arcana-strength-sample.png', alt: 'Gravura mística de uma mulher junto a um leão', caption: 'A Força', number: 'VIII' },
      'arcana-hermit': { src: 'assets/mystic/arcana-hermit-sample.png', alt: 'Gravura mística do Eremita com uma lanterna', caption: 'O Eremita', number: 'IX' },
      'arcana-wheel': { src: 'assets/mystic/arcana-wheel-sample.png', alt: 'Gravura mística da Roda da Fortuna entre nuvens', caption: 'A Roda da Fortuna', number: 'X' },
      'arcana-justice': { src: 'assets/mystic/arcana-justice-sample.png', alt: 'Gravura mística da Justiça com espada e balança', caption: 'A Justiça', number: 'XI' },
      'arcana-hanged': { src: 'assets/mystic/arcana-hanged-sample.png', alt: 'Gravura mística do Enforcado suspenso de cabeça para baixo', caption: 'O Enforcado', number: 'XII' },
      'arcana-death': { src: 'assets/mystic/arcana-death-sample.png', alt: 'Gravura mística de um cavaleiro esquelético montado em um cavalo', caption: 'A Morte', number: 'XIII' },
      'arcana-temperance': { src: 'assets/mystic/arcana-temperance-sample.png', alt: 'Gravura mística da Temperança vertendo água entre dois cálices', caption: 'A Temperança', number: 'XIV' },
      'arcana-devil': { src: 'assets/mystic/arcana-devil-sample.png', alt: 'Gravura mística simbólica do Diabo acima de duas figuras acorrentadas', caption: 'O Diabo', number: 'XV' },
      'arcana-tower': { src: 'assets/mystic/arcana-tower-sample.png', alt: 'Gravura mística de uma torre atingida por um raio', caption: 'A Torre', number: 'XVI' },
      'arcana-star': { src: 'assets/mystic/arcana-star-sample.png', alt: 'Gravura mística de uma mulher sob a estrela da noite', caption: 'A Estrela', number: 'XVII' },
      'arcana-moon': { src: 'assets/mystic/arcana-moon-sample.png', alt: 'Gravura mística de uma lua sobre duas torres e um caminho', caption: 'A Lua', number: 'XVIII' },
      'arcana-sun': { src: 'assets/mystic/arcana-sun-sample.png', alt: 'Gravura mística do Sol radiante sobre um jardim', caption: 'O Sol', number: 'XIX' },
      'arcana-judgement': { src: 'assets/mystic/arcana-judgement-sample.png', alt: 'Gravura mística de um anjo chamando figuras ao despertar', caption: 'O Julgamento', number: 'XX' },
      'arcana-world': { src: 'assets/mystic/arcana-world-sample.png', alt: 'Gravura mística de uma figura dançando dentro de uma coroa oval', caption: 'O Mundo', number: 'XXI' },
    };
    return samples[id] ?? null;
  }
  artPendingMessage(id: string): string {
    if (id.startsWith('arcana-')) return 'A ilustração desta carta ainda está em preparação. Esta opção permanece selecionável.';
    return 'A ilustração deste símbolo não está disponível.';
  }

  private loadProfile(): void {
    this.profile = this.profiles.profile;
    if (!this.profile) {
      if (this.mode === 'create') void this.restoreProfileDraft();
      return;
    }
    this.username = this.profile.username;
    this.selectedAvatar = this.profile.avatar as ProfileAvatar;
    this.imageSource = this.profile.avatarSource ?? 'preset';
    this.savedImageRef = this.profile.customImageRef ?? null;
    this.savedCoverRef = this.profile.coverImageRef ?? null;
    if (this.imageSource === 'custom' && this.savedImageRef) {
      void this.images.load(this.savedImageRef).then((image) => {
        if (image) this.setPreviewUrl(URL.createObjectURL(image));
        else this.imageError = 'A foto não foi encontrada no armazenamento local.';
      }).catch((error: unknown) => { this.imageError = this.errorMessage(error); });
    }
    if (this.savedCoverRef) void this.images.load(this.savedCoverRef).then((image) => { if (image) this.setCoverPreviewUrl(URL.createObjectURL(image)); else this.coverError = 'A capa não foi encontrada no armazenamento local.'; }).catch((error: unknown) => { this.coverError = this.errorMessage(error); });
  }

  private async restoreProfileDraft(): Promise<void> {
    const draft = this.accounts.profileDraft;
    if (!draft) return;
    this.pendingSymbols = { zodiacId: draft.zodiacId ?? null, arcanaId: draft.arcanaId ?? null };
    if (draft.imageRef) {
      this.savedImageRef = draft.imageRef;
      this.imageSource = 'custom';
      const image = await this.images.load(draft.imageRef).catch(() => null);
      if (image) this.setPreviewUrl(URL.createObjectURL(image));
    }
    if (draft.coverImageRef) {
      this.savedCoverRef = draft.coverImageRef;
      const image = await this.images.load(draft.coverImageRef).catch(() => null);
      if (image) this.setCoverPreviewUrl(URL.createObjectURL(image));
    }
  }

  private setPreviewUrl(url: string): void {
    this.revokePreviewUrl();
    this.imagePreviewUrl = url;
  }
  private revokePreviewUrl(): void {
    if (this.imagePreviewUrl && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(this.imagePreviewUrl);
    this.imagePreviewUrl = null;
  }
  private setCoverPreviewUrl(url: string): void { this.revokeCoverPreviewUrl(); this.coverPreviewUrl = url; }
  private revokeCoverPreviewUrl(): void { if (this.coverPreviewUrl) URL.revokeObjectURL(this.coverPreviewUrl); this.coverPreviewUrl = null; }
  private normalizeName(value: string): string { return normalizeNickname(value); }
  private errorMessage(error: unknown): string { return error instanceof Error ? error.message : 'Não foi possível salvar a imagem.'; }
}
