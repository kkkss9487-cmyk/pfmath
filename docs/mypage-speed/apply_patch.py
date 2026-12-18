"""마이페이지 경량화 패치: 화면 HTML 안에 글자로 박힌 그림(base64)을 pfmath 그림 주소로 바꿉니다.

사용법:  python3 apply_patch.py 원본.html 결과.html [원본2.html 결과2.html ...]
- 그림 내용의 지문(SHA-256)이 아래 목록과 정확히 같은 것만 바꿉니다 (다른 그림은 그대로 둠).
- 원본 파일은 건드리지 않고 결과 파일을 따로 만듭니다. 결과 파일 이름이 원본과 같으면 멈춥니다.
- 처음 보는 그림이 있으면 개수를 알려 줍니다.
"""
import hashlib, re, sys

BASE = "https://kkkss9487-cmyk.github.io/pfmath/assets/mypage/v1/"
KNOWN = {
  "5158a9c4c4d029ea6e584644e8f323b870ffa80e59e80402901d88f420469905": "badge/crown-1.webp",
  "a04ac876048a7bf1ce40227c3a2604dacc69f54c12c65040fe946ed091d22c57": "badge/crown-2.webp",
  "371461b47e1c599c568bcd0ad6221e3d1079148a75c8fa9c0d65acbab1210bbd": "badge/crown-3.webp",
  "48e48260daf699d8ac84b8d9578750db050a4fd7de5e27e9b4d29713c96c12da": "badge/diamond-1.webp",
  "f78c914bf2e350f276f055ed13347ae5f225789ce564dd1ffbb776f8d0e9b96a": "badge/diamond-2.webp",
  "eca8941ba7e84729a620bbc87d39c81d00fd1f6db4c1059c0dd984011264710e": "badge/diamond-3.webp",
  "db5e2d9eb1c27d17681034397b9d6a8792e883f483dbc1c816eeb58ed0740355": "badge/perfect100-1.webp",
  "51c494beb050c7f8afd3299919fddfca9fe8635342a8cdfa18ffaf10427db7ed": "badge/perfect100-2.webp",
  "ac30b8ec692cca7f12c32aefae20584bca79ed9b671acc4b88486402d177efbc": "badge/perfect100-3.webp",
  "f410d610274083314548a87051cce5b4dd9fc201bbd166d02e21b659d6e76b9c": "badge/phoenix-1.webp",
  "5aef920a7cf8796cb69c7f5b493a5d10e46c3467f8ebc3babe5d1071e553c391": "badge/phoenix-2.webp",
  "e21673c6b240a38fe9c7a16dc82c689e181df41229f3b5dbfff2083562a929ac": "badge/phoenix-3.webp",
  "196621dcd593277a1dd25abc7043d94898c0b8be52ab83dfef398a628320afb1": "badge/quill-1.webp",
  "ab392aa7ae0adda9106227c162f0b2aa99a37d4494255df204672d1a1716bb3a": "badge/quill-2.webp",
  "cfef87caaa6818f41cb392d346a654fd856a4fc98a3499d59d9a3c6e3027df34": "badge/quill-3.webp",
  "1e42845703881a8258baaf9b368f5541bd5147b2844cb6de644fa685844d360a": "badge/rocket-1.webp",
  "4b4d4c3979ee0216adc049e5da2eda6ec0ab1d8fb9203f1f13ba2052985cf9fc": "badge/rocket-2.webp",
  "fa91f0e524df0c4ae5adb62215b18a88692e246eca2290e690e1390dd65110dc": "badge/rocket-3.webp",
  "04526244038fc155284ef47a934c2180111babf23b2bf27b29fa22929fe3aa1b": "badge/sprout-1.webp",
  "886367ed63941f1a6ae496d13ccb027494d8520af5684337cf3964597b0fe058": "badge/sprout-2.webp",
  "17ce92ecde0318944c03538e90044dda0f0eafd7071b6b19e68d9a2ca026b28d": "badge/sprout-3.webp",
  "9273a48f5f881591b7546a3038dfce5a03d68ca6a056448458469d75f9098dd5": "badge/star-1.webp",
  "bb765f0e314de9dcb8a0cddd7fac93458d2fa95f556ae5d7ca5afda31c4ecf07": "badge/star-2.webp",
  "6f0a28ddcd3e573eb5e213e6451fbd28c7be9a2537ba1711d317f11bf34d43f7": "badge/star-3.webp",
  "30b534728922e0a4c569c086454f3e1b68bf6cc55393d5c0c3985ee6fd6d6e45": "badge/target-1.webp",
  "5ffb9e573cfc6ffbdc6f9d8be37260e872b14d03b80a88dca2e5a26bbe09bbd7": "badge/target-2.webp",
  "0b2031c62e7284a4f003673fa2cf64215dc54678e5b8a63f55da6febe1ebde03": "badge/target-3.webp",
  "eba64f8c6172591dfcc052a457b71e1f78aca73c5c4933476a45b137f4250e18": "hero/autumn.webp",
  "0ead3f94778afe077a7841b95e1cb8132e7d84e095522d87cee84664a859a95e": "hero/spring.webp",
  "e56dce1a9104bb414352a957d0475b1dc793279015caba0663c1e9629a20b8b6": "hero/summer.webp",
  "69925a43ee1c56ed9d3341207f9637c3534474f480947b7e9e4d969a379b093c": "hero/winter.webp"
}
PAT = re.compile(r"data:image/webp;base64,([A-Za-z0-9+/=]+)")

def patch(text):
    hit, unknown = 0, 0
    def rep(m):
        nonlocal hit, unknown
        p = KNOWN.get(hashlib.sha256(m.group(1).encode()).hexdigest())
        if p:
            hit += 1
            return BASE + p
        unknown += 1
        return m.group(0)
    return PAT.sub(rep, text), hit, unknown

args = sys.argv[1:]
if not args or len(args) % 2:
    sys.exit("사용법: python3 apply_patch.py 원본.html 결과.html [...]")
total = 0
for src, dst in zip(args[::2], args[1::2]):
    if src == dst:
        sys.exit("결과 파일 이름을 원본과 다르게 해 주세요 (원본 보존): " + src)
    s = open(src, encoding="utf-8").read()
    out, hit, unknown = patch(s)
    open(dst, "w", encoding="utf-8").write(out)
    total += hit
    print("%s → %s : 그림 %d개 교체, 모르는 그림 %d개, 크기 %d → %d자" % (src, dst, hit, unknown, len(s), len(out)))
print("합계 교체", total, "개" if total else "개 — 그림이 이 파일들에 없거나 서버(.gs)에서 만들어지는 것 같습니다")
