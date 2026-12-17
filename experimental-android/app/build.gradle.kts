plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

// Número da versão vem do GitHub Actions (cada compilação sobe 1).
val numero = (System.getenv("VERSAO_CODIGO") ?: "1").toInt()
// Assinatura: a chave secreta (chave.jks, vinda dos segredos do GitHub) se existir;
// senão a assinatura-publica.jks do repositório (não é segredo; só garante que cada
// versão nova instale por cima da anterior, sem desinstalar).
val chaveSecreta = file("chave.jks")
val chave = if (chaveSecreta.exists()) chaveSecreta else file("assinatura-publica.jks")
val senha = if (chaveSecreta.exists()) System.getenv("KS_SENHA") else "android"

android {
    namespace = "com.caudadegato.financas"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.caudadegato.financas.experimental"
        minSdk = 30
        targetSdk = 34
        versionCode = numero
        versionName = "0.1.$numero"
    }

    signingConfigs {
        create("lucas") {
            storeFile = chave
            storePassword = senha
            keyAlias = "financas"
            keyPassword = senha
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("lucas")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    buildFeatures { compose = true }
    lint {
        abortOnError = false
        checkReleaseBuilds = false
    }
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2024.12.01"))
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-core")
    implementation("androidx.work:work-runtime-ktx:2.10.0")
}
