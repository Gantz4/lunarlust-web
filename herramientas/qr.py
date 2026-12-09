# Codificador QR mínimo (modo byte, versiones 1-10, corrección M). Basado en el algoritmo estándar ISO 18004.
import sys
ECC_M_CW = [-1,10,16,26,18,24,16,18,22,22,26]          # codewords ECC por bloque (M)
BLOQUES_M = [-1,1,1,1,2,2,4,4,4,5,5]                   # nº de bloques (M)
def bloques_rs(ver): return BLOQUES_M[ver]
def num_raw_modules(ver):
    r = (16*ver+128)*ver+64
    if ver >= 2:
        n = ver//7+2; r -= (25*n-10)*n-55
        if ver >= 7: r -= 36
    return r
def data_cw(ver): return num_raw_modules(ver)//8 - ECC_M_CW[ver]*BLOQUES_M[ver]
def gf_mul(x,y):
    z=0
    for i in range(7,-1,-1):
        z=(z<<1)^((z>>7)*0x11D); z^=((y>>i)&1)*x
    return z
def rs_divisor(deg):
    r=[0]*(deg-1)+[1]; root=1
    for _ in range(deg):
        for j in range(deg):
            r[j]=gf_mul(r[j],root)
            if j+1<deg: r[j]^=r[j+1]
        root=gf_mul(root,2)
    return r
def rs_rem(data,div):
    r=[0]*len(div)
    for b in data:
        f=b^r.pop(0); r.append(0)
        for i,c in enumerate(div): r[i]^=gf_mul(c,f)
    return r
def encode(text):
    data=text.encode('utf-8')
    for ver in range(1,11):
        cap=data_cw(ver)*8
        cc = 8 if ver<10 else 16
        if 4+cc+len(data)*8 <= cap: break
    else: raise SystemExit("texto largo")
    bits=[]
    def add(v,n): bits.extend((v>>i)&1 for i in range(n-1,-1,-1))
    add(4,4); add(len(data),cc)
    for b in data: add(b,8)
    add(0,min(4,cap-len(bits)))
    add(0,(-len(bits))%8)
    pad=0xEC
    while len(bits)<cap: add(pad,8); pad^=0xEC^0x11
    dcw=[int(''.join(map(str,bits[i:i+8])),2) for i in range(0,len(bits),8)]
    # bloques + ECC + intercalado
    nb=BLOQUES_M[ver]; eccl=ECC_M_CW[ver]; raw=num_raw_modules(ver)//8
    nshort=nb-raw%nb; shortlen=raw//nb
    div=rs_divisor(eccl); blocks=[]; k=0
    for i in range(nb):
        dl=shortlen-eccl+(0 if i<nshort else 1)
        d=dcw[k:k+dl]; k+=dl
        e=rs_rem(d,div)
        if i<nshort: d=d+[None]
        blocks.append(d+e)
    res=[]
    for i in range(len(blocks[0])):
        for j,b in enumerate(blocks):
            if i!=shortlen-eccl or j>=nshort: res.append(b[i])
    return ver,res
def build(text):
    ver,cw=encode(text); n=ver*4+17
    M=[[0]*n for _ in range(n)]; F=[[False]*n for _ in range(n)]
    def setf(x,y,d): M[y][x]=1 if d else 0; F[y][x]=True
    for i in range(n): setf(6,i,i%2==0); setf(i,6,i%2==0)
    def finder(cx,cy):
        for dy in range(-4,5):
            for dx in range(-4,5):
                x,y=cx+dx,cy+dy
                if 0<=x<n and 0<=y<n: setf(x,y,max(abs(dx),abs(dy)) not in (2,4))
    finder(3,3); finder(n-4,3); finder(3,n-4)
    if ver>=2:
        k=ver//7+2; step=(ver*8+k*3+5)//(k*4-4)*2
        pos=[6]+[n-7-i*step for i in range(k-1)][::-1]
        for i in range(k):
            for j in range(k):
                if (i==0 and j==0) or (i==0 and j==k-1) or (i==k-1 and j==0): continue
                for dy in range(-2,3):
                    for dx in range(-2,3): setf(pos[i]+dx,pos[j]+dy,max(abs(dx),abs(dy))!=1)
    def fmt(mask):
        data=(0<<3)|mask   # M = 00
        rem=data
        for _ in range(10): rem=(rem<<1)^((rem>>9)*0x537)
        bits=((data<<10)|rem)^0x5412
        g=lambda i:(bits>>i)&1
        for i in range(6): setf(8,i,g(i))
        setf(8,7,g(6)); setf(8,8,g(7)); setf(7,8,g(8))
        for i in range(9,15): setf(14-i,8,g(i))
        for i in range(8): setf(n-1-i,8,g(i))
        for i in range(8,15): setf(8,n-15+i,g(i))
        setf(8,n-8,1)
    fmt(0)
    if ver>=7:
        rem=ver
        for _ in range(12): rem=(rem<<1)^((rem>>11)*0x1F25)
        bits=(ver<<12)|rem
        for i in range(18):
            b=(bits>>i)&1; a=n-11+i%3; c=i//3
            setf(a,c,b); setf(c,a,b)
    # datos en zigzag
    i=0; allbits=[(c>>(7-j))&1 for c in cw for j in range(8)]
    right=n-1
    while right>=1:
        if right==6: right=5
        for vert in range(n):
            for j in range(2):
                x=right-j; up=((right+1)&2)==0
                y=n-1-vert if up else vert
                if not F[y][x] and i<len(allbits): M[y][x]=allbits[i]; i+=1
        right-=2
    masks=[lambda x,y:(x+y)%2==0,lambda x,y:y%2==0,lambda x,y:x%3==0,lambda x,y:(x+y)%3==0,
           lambda x,y:(x//3+y//2)%2==0,lambda x,y:x*y%2+x*y%3==0,lambda x,y:(x*y%2+x*y%3)%2==0,lambda x,y:((x+y)%2+x*y%3)%2==0]
    def apply(m):
        for y in range(n):
            for x in range(n):
                if not F[y][x] and masks[m](x,y): M[y][x]^=1
    def penalty():
        p=0
        for rows in (M,[list(c) for c in zip(*M)]):
            for r in rows:
                run=1
                for a in range(1,n):
                    if r[a]==r[a-1]: run+=1
                    else:
                        if run>=5: p+=run-2
                        run=1
                if run>=5: p+=run-2
                s=''.join(map(str,r))
                p+=40*(s.count('10111010000')+s.count('00001011101'))
        for y in range(n-1):
            for x in range(n-1):
                if M[y][x]==M[y][x+1]==M[y+1][x]==M[y+1][x+1]: p+=3
        dark=sum(map(sum,M)); total=n*n
        p+=(abs(dark*20-total*10)+total-1)//total*10 - 10
        return p
    best=None
    for m in range(8):
        apply(m); fmt(m); pen=penalty()
        if best is None or pen<best[0]: best=(pen,m)
        apply(m)
    apply(best[1]); fmt(best[1])
    return M
if __name__=="__main__":
    M=build(sys.argv[1])
    print(len(M))
    for r in M: print(''.join('#' if v else '.' for v in r))
