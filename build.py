d=open("data2.json").read();d2=open("data_s2.json").read();d3=open("data_s3.json").read()
open("season-averages.html","w").write(open("tpl.html").read().replace("__DATA3__",d3).replace("__DATA2__",d2).replace("__DATA__",d))
