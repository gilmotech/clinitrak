package be.clinitrak.auth.license;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("scripts/license/LicenseTool — licence émise lisible par le vérificateur")
class LicenseToolCompatibilityTest {

    @TempDir Path dir;

    @Test
    void issuedLicenseIsAccepted() throws Exception {
        Path tool = Path.of("..", "scripts", "license", "LicenseTool.java").toAbsolutePath().normalize();
        run(tool, "genkey", dir.toString());
        run(tool, "issue", dir.resolve("private.key").toString(), dir.resolve("out.license").toString(),
            "LIC-42", "Hôpital Test", "hopital-test", "2026-01-01", "2026-12-31", "CTC", "ETHICS:2026-06-30");

        License l = LicenseVerifier.verify(Files.readString(dir.resolve("out.license")),
            LicenseVerifier.parsePublicKey(Files.readString(dir.resolve("public.key"))));
        assertThat(l.licenseId()).isEqualTo("LIC-42");
        assertThat(l.customer()).isEqualTo("Hôpital Test");
        assertThat(l.validUntil()).isEqualTo(LocalDate.of(2026, 12, 31));
        assertThat(l.modules()).extracting(License.Module::code).containsExactly("CTC", "ETHICS");
        assertThat(l.modules().get(1).validUntil()).isEqualTo(LocalDate.of(2026, 6, 30));
    }

    private static void run(Path tool, String... args) throws Exception {
        String[] cmd = new String[args.length + 3];
        cmd[0] = Path.of(System.getProperty("java.home"), "bin", "java").toString();
        cmd[1] = "-Dfile.encoding=UTF-8";
        cmd[2] = tool.toString();
        System.arraycopy(args, 0, cmd, 3, args.length);
        Process p = new ProcessBuilder(cmd).redirectErrorStream(true).start();
        String out = new String(p.getInputStream().readAllBytes());
        assertThat(p.waitFor()).as(out).isZero();
    }
}
