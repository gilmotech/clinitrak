// Outil vendeur : génération de clés et émission de licences CliniTrak (JWS EdDSA / Ed25519).
// Aucune dépendance : java scripts/license/LicenseTool.java <commande> …
//
//   genkey  <dossier>                       → private.key (À GARDER SECRÈTE, hors git) et public.key (Base64 X.509,
//                                             à mettre dans clinitrak.deployment.public-key / CLINITRAK_LICENSE_PUBLIC_KEY)
//   issue   <private.key> <sortie> <licenseId> <client> <tenantSlug> <validFrom> <validUntil> <MODULE[:finISO]>…
//                                           → fichier de licence (ex : CTC ETHICS:2027-03-31)
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.*;
import java.security.spec.PKCS8EncodedKeySpec;
import java.time.LocalDate;
import java.util.*;

public class LicenseTool {

    public static void main(String[] a) throws Exception {
        if (a.length >= 2 && a[0].equals("genkey")) {
            KeyPair p = KeyPairGenerator.getInstance("Ed25519").generateKeyPair();
            Path dir = Files.createDirectories(Path.of(a[1]));
            Files.writeString(dir.resolve("private.key"), Base64.getEncoder().encodeToString(p.getPrivate().getEncoded()));
            Files.writeString(dir.resolve("public.key"), Base64.getEncoder().encodeToString(p.getPublic().getEncoded()));
            System.out.println("Clés écrites dans " + dir + " — ne JAMAIS committer private.key");
        } else if (a.length >= 9 && a[0].equals("issue")) {
            PrivateKey key = KeyFactory.getInstance("Ed25519").generatePrivate(
                new PKCS8EncodedKeySpec(Base64.getDecoder().decode(Files.readString(Path.of(a[1])).trim())));
            LocalDate from = LocalDate.parse(a[6]), until = LocalDate.parse(a[7]);
            if (until.isBefore(from)) throw new IllegalArgumentException("validUntil avant validFrom");
            List<String> mods = new ArrayList<>();
            for (int i = 8; i < a.length; i++) {
                String[] m = a[i].split(":");
                mods.add("{\"code\":" + q(m[0]) + (m.length > 1 ? ",\"validUntil\":" + q(LocalDate.parse(m[1]).toString()) : "") + "}");
            }
            String header = b64("{\"alg\":\"EdDSA\"}");
            String payload = b64("{\"sub\":" + q(a[3]) + ",\"customer\":" + q(a[4]) + ",\"tenantSlug\":" + q(a[5])
                + ",\"validFrom\":" + q(from.toString()) + ",\"validUntil\":" + q(until.toString())
                + ",\"modules\":[" + String.join(",", mods) + "],\"limits\":{}}");
            Signature s = Signature.getInstance("Ed25519");
            s.initSign(key);
            s.update((header + "." + payload).getBytes(StandardCharsets.US_ASCII));
            Files.writeString(Path.of(a[2]), header + "." + payload + "."
                + Base64.getUrlEncoder().withoutPadding().encodeToString(s.sign()));
            System.out.println("Licence " + a[3] + " écrite dans " + a[2]);
        } else {
            System.err.println("Usage : genkey <dossier> | issue <private.key> <sortie> <id> <client> <tenantSlug> <from> <until> <MODULE[:fin]>…");
            System.exit(2);
        }
    }

    private static String q(String s) {
        return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"") + "\"";
    }

    private static String b64(String s) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(s.getBytes(StandardCharsets.UTF_8));
    }
}
