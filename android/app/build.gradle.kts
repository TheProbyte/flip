import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val release = Properties().apply { rootDir.resolve("../version.properties").inputStream().use(::load) }
val gameDist = rootDir.resolve("../game/dist")

// The signing key never lives in the repo. CI and local release builds pass it in.
val keyFile: String? = System.getenv("FLIP_KEYSTORE")
val storePass: String? = System.getenv("FLIP_KEYSTORE_PASSWORD")

android {
    namespace = "com.theprobyte.flip"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.theprobyte.flip" // never change: Android would treat it as another app
        minSdk = 26
        targetSdk = 36
        versionCode = release.getProperty("versionCode").toInt()
        versionName = release.getProperty("versionName")
        buildConfigField("String", "UPDATE_BASE", "\"https://github.com/TheProbyte/flip/releases/\"")
    }
    buildFeatures.buildConfig = true

    signingConfigs {
        if (keyFile != null) create("release") {
            storeFile = file(keyFile)
            storePassword = storePass
            keyAlias = "flip"
            keyPassword = storePass
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.findByName("release")
        }
        debug {
            applicationIdSuffix = ".debug"
            // Try the whole update flow against a local server: -PupdateBase=http://10.0.2.2:8000/releases/
            providers.gradleProperty("updateBase").orNull?.let {
                buildConfigField("String", "UPDATE_BASE", "\"$it\"")
            }
            providers.gradleProperty("testVersion").orNull?.let { defaultConfig.versionCode = it.toInt() }
        }
    }
    sourceSets["main"].assets.srcDir(gameDist)
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions.jvmTarget = "17"
}

dependencies {
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20250517") // the real thing; Android's is stubbed in unit tests
}

tasks.named("preBuild") {
    doFirst {
        check(gameDist.resolve("index.html").exists()) { "Build the game first: cd game && npm ci && npm run build" }
    }
}
