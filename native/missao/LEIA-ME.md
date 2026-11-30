# Missão · shell nativa (iOS e Android)

A app não tem código próprio: a shell abre `https://www.morethanmoney.pt/ricardogarcia/app`.
Assim, uma alteração no site chega às apps sem nova build. Só é preciso nova build quando muda
a shell (ícone, nome, permissões, versão).

- Identificador: `pt.morethanmoney.missao` (Android e iOS)
- Nome: Missão

## Android (APK direto, sem Google Play por agora)

Feito no Mac, com o Android Studio 2026.1 (Java 21 embutido) e o SDK 34 do disco externo.

1. `npm install` nesta pasta, depois `npx cap add android`
2. Keystore só desta app, fora do repositório: `keytool -genkeypair` em `/Volumes/Disco externo/Ricardo/Programação/Missão-keystore/`
3. `android/keystore.properties` (fora do git) com os caminhos e as palavras-passe
4. `cd android && ./gradlew assembleRelease`
5. APK assinado em `android/app/build/outputs/apk/release/`, copiado para `public/ricardogarcia/downloads/missao.apk`

Nunca pôr a keystore nem as palavras-passe no repositório.

## iOS

`npx cap add ios`, abrir no Xcode, equipa 2V2XZ23T68, distribuição por TestFlight.
