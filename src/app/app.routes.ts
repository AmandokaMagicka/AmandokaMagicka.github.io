import { isDevMode } from '@angular/core';
import { Routes } from '@angular/router';
import { HomePage } from './features/home/home-page';
import { characterCreatorSessionGuard } from './features/characters/character-creator.guard';

export const routes: Routes = [
  { path: '', component: HomePage, title: 'Início | Amandoka Magicka' },
  { path: 'sobre', loadComponent: () => import('./features/home/about-page').then((page) => page.AboutPage), title: 'Sobre | Amandoka Magicka' },
  { path: 'legado', loadComponent: () => import('./features/home/legacy-page').then((page) => page.LegacyPage), title: 'Seu legado | Amandoka Magicka' },
  { path: 'perfil', loadComponent: () => import('./features/profile/profile-page').then((page) => page.ProfilePage), title: 'Perfil local | Amandoka Magicka' },
  { path: 'dados', loadComponent: () => import('./features/dice/dice-page').then((page) => page.DicePage), title: 'Dados & rolagens | Amandoka Magicka' },
  { path: 'dev/estudio-assets', loadComponent: () => import('./features/characters/miniature-asset-studio-page').then((page) => page.MiniatureAssetStudioPage),
    canActivate: [() => isDevMode()], title: 'Estúdio de Assets | Amandoka Magicka' },
  { path: 'dev/arcano-onirico', loadComponent: () => import('./features/design/arcano-catalog-page').then((page) => page.ArcanoCatalogPage),
    canActivate: [() => isDevMode()], title: 'Catálogo Arcano Onírico | Amandoka Magicka' },
  { path: 'personagens', pathMatch: 'full', loadComponent: () => import('./features/characters/character-library-page').then((page) => page.CharacterLibraryPage),
    canActivate: [characterCreatorSessionGuard], title: 'Meus personagens | Amandoka Magicka' },
  { path: 'personagens/:id/ficha', loadComponent: () => import('./features/characters/character-sheet-page').then((page) => page.CharacterSheetPage),
    canActivate: [characterCreatorSessionGuard], title: 'Ficha de jogo | Amandoka Magicka' },
  { path: 'personagens/:id/tabuleiro', loadComponent: () => import('./features/adventure/adventure-board-page').then((page) => page.AdventureBoardPage),
    canActivate: [characterCreatorSessionGuard], title: 'Tabuleiro de aventura | Amandoka Magicka' },
  { path: 'aventuras', loadComponent: () => import('./features/adventure/adventure-library-page').then((page) => page.AdventureLibraryPage),
    canActivate: [characterCreatorSessionGuard], title: 'Aventuras | Amandoka Magicka' },
  { path: 'aventuras/:id/testar', loadComponent: () => import('./features/adventure/adventure-test-session-page').then((page) => page.AdventureTestSessionPage),
    canActivate: [characterCreatorSessionGuard], title: 'Sessão de teste | Amandoka Magicka' },
  { path: 'aventuras/:id/editar', loadComponent: () => import('./features/adventure/adventure-editor-page').then((page) => page.AdventureEditorPage),
    canActivate: [characterCreatorSessionGuard], title: 'Editor de aventura | Amandoka Magicka' },
  { path: 'mapas', loadComponent: () => import('./features/adventure/map-library-page').then((page) => page.MapLibraryPage),
    canActivate: [characterCreatorSessionGuard], title: 'Mapas | Amandoka Magicka' },
  { path: 'mapas/:id/editar', loadComponent: () => import('./features/adventure/map-editor-page').then((page) => page.MapEditorPage),
    canActivate: [characterCreatorSessionGuard], title: 'Editor de mapa | Amandoka Magicka' },
  { path: 'pacotes', loadComponent: () => import('./features/content/content-pack-library-page').then((page) => page.ContentPackLibraryPage),
    canActivate: [characterCreatorSessionGuard], title: 'Pacotes Homebrew | Amandoka Magicka' },
  { path: 'personagens/criar', loadComponent: () => import('./features/characters/character-creator-page').then((page) => page.CharacterCreatorPage),
    canActivate: [characterCreatorSessionGuard], title: 'Criar personagem | Amandoka Magicka' },
  { path: '**', redirectTo: '' },
];
