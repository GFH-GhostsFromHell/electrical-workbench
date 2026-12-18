import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.util.zip.*;
public class CheckZip {
 public static void main(String[] a) throws Exception {
  Path in=Path.of(a[0]), output=Path.of(a[1]);
  Set<String> expected=Set.of("electrical-route-native.rvt","electrical-route-concept.pdf","native-quantities.json");
  try(ZipFile z=new ZipFile(in.toFile())) {
   if(z.size()!=3 || !z.stream().map(ZipEntry::getName).collect(java.util.stream.Collectors.toSet()).equals(expected)) throw new IOException("archive members");
   for(String name:expected) {
    ZipEntry entry=z.getEntry(name);
    long size=entry.getSize();
    if(size<=0 || size>100_000_000 || (name.endsWith(".json")&&size>1_000_000) || (name.endsWith(".rvt")&&size<=1000)) throw new IOException("size");
    try(InputStream is=z.getInputStream(entry)){
     byte[] bytes=is.readNBytes((int)size+1);
     CRC32 crc=new CRC32(); crc.update(bytes);
     if(bytes.length!=size || crc.getValue()!=entry.getCrc()) throw new IOException("CRC mismatch");
     if(name.endsWith(".pdf")&&!new String(bytes,0,5,java.nio.charset.StandardCharsets.US_ASCII).equals("%PDF-")) throw new IOException("PDF signature");
     Files.write(output.resolve(name),bytes,StandardOpenOption.CREATE_NEW);
     System.out.println(name+" bytes="+size);
    }
   }
  }
 }
}
